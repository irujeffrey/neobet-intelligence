// Shared raw historical-data utilities only. This module never reads predictions.
export const OUTCOMES = ["home", "draw", "away"];

export function normalize(probabilities) {
  const bounded = probabilities.map((value) => Math.max(1e-9, Number.isFinite(value) ? value : 1 / 3));
  const total = bounded.reduce((sum, value) => sum + value, 0);
  return Object.fromEntries(OUTCOMES.map((outcome, index) => [outcome, bounded[index] / total]));
}

export function outcome(homeGoals, awayGoals) {
  return homeGoals > awayGoals ? "home" : homeGoals < awayGoals ? "away" : "draw";
}

export function rowsBefore(rows, targetDate) {
  const cutoff = Date.parse(`${targetDate}T00:00:00.000Z`);
  return rows.filter((row) => Date.parse(`${row.match_date}T00:00:00.000Z`) < cutoff);
}

function teamStats(rows, team) {
  const matches = rows.filter((row) => row.home_team === team || row.away_team === team);
  let scored = 0; let conceded = 0; let wins = 0; let draws = 0; let losses = 0;
  for (const row of matches) {
    const home = row.home_team === team;
    const gf = Number(home ? row.home_goals : row.away_goals);
    const ga = Number(home ? row.away_goals : row.home_goals);
    scored += gf; conceded += ga;
    if (gf > ga) wins += 1; else if (gf === ga) draws += 1; else losses += 1;
  }
  const n = matches.length;
  return { matches: n, scored: n ? scored / n : 1.2, conceded: n ? conceded / n : 1.2,
    winRate: n ? wins / n : 1 / 3, drawRate: n ? draws / n : 1 / 3, lossRate: n ? losses / n : 1 / 3,
    pointsRate: n ? (3 * wins + draws) / (3 * n) : 1 / 3 };
}

export function features(rows, homeTeam, awayTeam, targetDate, window = 30) {
  const prior = rowsBefore(rows, targetDate);
  const recent = prior.slice(-window * 2);
  const home = teamStats(recent, homeTeam);
  const away = teamStats(recent, awayTeam);
  const league = prior.length ? prior : recent;
  const drawRate = league.length ? league.filter((row) => Number(row.home_goals) === Number(row.away_goals)).length / league.length : 1 / 3;
  const homeGoals = league.length ? league.reduce((sum, row) => sum + Number(row.home_goals), 0) / league.length : 1.35;
  const awayGoals = league.length ? league.reduce((sum, row) => sum + Number(row.away_goals), 0) / league.length : 1.1;
  return { home, away, drawRate, homeGoals, awayGoals, sample: prior.length,
    goalDiff: (home.scored - home.conceded) - (away.scored - away.conceded),
    formDiff: home.pointsRate - away.pointsRate,
    attackDiff: home.scored - away.scored,
    defenseDiff: away.conceded - home.conceded,
    homeTeam, awayTeam, targetDate };
}

export function poisson1x2(homeLambda, awayLambda, maxGoals = 8) {
  const factorial = (n) => n < 2 ? 1 : Array.from({ length: n }, (_, i) => i + 1).reduce((a, b) => a * b, 1);
  const pmf = (lambda, goals) => Math.exp(-Math.max(0.05, lambda)) * (Math.max(0.05, lambda) ** goals) / factorial(goals);
  const scoreline = [];
  for (let h = 0; h <= maxGoals; h += 1) for (let a = 0; a <= maxGoals; a += 1) {
    const probability = pmf(homeLambda, h) * pmf(awayLambda, a);
    scoreline.push({ home: h, away: a, probability });
  }
  // The finite grid omits the Poisson tail. Renormalize it so the returned
  // scoreline is a proper distribution and its aggregation is self-consistent.
  const mass = scoreline.reduce((sum, row) => sum + row.probability, 0);
  const normalizedScoreline = scoreline.map((row) => ({ ...row, probability: row.probability / mass }));
  const buckets = [0, 0, 0];
  for (const row of normalizedScoreline) {
    if (row.home > row.away) buckets[0] += row.probability;
    else if (row.home === row.away) buckets[1] += row.probability;
    else buckets[2] += row.probability;
  }
  return { probabilities: normalize(buckets), scoreline: normalizedScoreline };
}

export function eloRatings(rows) {
  const ratings = new Map();
  const rating = (team) => ratings.get(team) ?? 1500;
  for (const row of [...rows].sort((a, b) => a.match_date.localeCompare(b.match_date))) {
    const home = rating(row.home_team); const away = rating(row.away_team);
    const expected = 1 / (1 + 10 ** ((away - home - 55) / 400));
    const actual = Number(row.home_goals) > Number(row.away_goals) ? 1 : Number(row.home_goals) === Number(row.away_goals) ? 0.5 : 0;
    const k = 20 + Math.min(10, Math.abs(Number(row.home_goals) - Number(row.away_goals)) * 2);
    ratings.set(row.home_team, home + k * (actual - expected));
    ratings.set(row.away_team, away + k * ((1 - actual) - (1 - expected)));
  }
  return ratings;
}

export function boundedLogit(value) { return Math.log(Math.max(1e-6, Math.min(1 - 1e-6, value)) / Math.max(1e-6, 1 - Math.min(1 - 1e-6, value))); }
export function sigmoid(value) { return 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, value)))); }
