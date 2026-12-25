const OUTCOMES = ["home", "draw", "away"];
export const GODMODE_FOOTBALL_MODEL = {
  id: "godmode-football-eb-poisson-1-0-0",
  sport: "football",
  name: "godmode-football-empirical-bayes-poisson",
  version: "1.0.0",
  family: "time_weighted_competition_shrunk_poisson",
};

const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const dateOnly = (value) => String(value || "").slice(0, 10);
const daysBetween = (from, to) => Math.max(0, (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
const normalize = (values) => {
  const bounded = values.map((value) => Math.max(1e-12, finite(value, 1 / 3)));
  const total = bounded.reduce((sum, value) => sum + value, 0);
  return Object.fromEntries(OUTCOMES.map((name, index) => [name, bounded[index] / total]));
};

function poisson(lambda, goals) {
  let factorial = 1;
  for (let index = 2; index <= goals; index += 1) factorial *= index;
  return Math.exp(-lambda) * (lambda ** goals) / factorial;
}

function preTargetRows(history, kickoffDate) {
  return history.filter((row) => dateOnly(row.match_date) < kickoffDate)
    .sort((a, b) => dateOnly(a.match_date).localeCompare(dateOnly(b.match_date)));
}

function selectCompetitionRows(rows, competition) {
  const competitionRows = rows.filter((row) => row.competition_name === competition || row.competition_code === competition);
  return competitionRows.length >= 20 ? { rows: competitionRows, mode: "competition", support: competitionRows.length } : { rows, mode: "global_fallback", support: competitionRows.length };
}

function weightedTeamStats(rows, team, cutoff) {
  const priorStrength = 3;
  let weight = 0; let scored = 0; let conceded = 0;
  for (const row of rows) {
    if (row.home_team !== team && row.away_team !== team) continue;
    const home = row.home_team === team;
    const goalsFor = finite(home ? row.home_goals : row.away_goals);
    const goalsAgainst = finite(home ? row.away_goals : row.home_goals);
    const decay = Math.exp(-0.8 * daysBetween(dateOnly(row.match_date), cutoff) / 365);
    weight += decay; scored += decay * goalsFor; conceded += decay * goalsAgainst;
  }
  return { matches: weight, scored: (1.35 * priorStrength + scored) / (priorStrength + weight), conceded: (1.15 * priorStrength + conceded) / (priorStrength + weight) };
}

function leagueRates(rows, cutoff) {
  let weight = 0; let homeGoals = 0; let awayGoals = 0;
  for (const row of rows) {
    const decay = Math.exp(-0.8 * daysBetween(dateOnly(row.match_date), cutoff) / 365);
    weight += decay; homeGoals += decay * finite(row.home_goals); awayGoals += decay * finite(row.away_goals);
  }
  return { weight, home: (1.35 * 3 + homeGoals) / (3 + weight), away: (1.15 * 3 + awayGoals) / (3 + weight) };
}

function scoreline(homeLambda, awayLambda, maxGoals = 8) {
  const raw = [];
  for (let home = 0; home <= maxGoals; home += 1) for (let away = 0; away <= maxGoals; away += 1) raw.push({ home, away, probability: poisson(homeLambda, home) * poisson(awayLambda, away) });
  const mass = raw.reduce((sum, row) => sum + row.probability, 0);
  const normalized = raw.map((row) => ({ ...row, probability: row.probability / mass }));
  const buckets = [0, 0, 0];
  for (const row of normalized) {
    if (row.home > row.away) buckets[0] += row.probability;
    else if (row.home === row.away) buckets[1] += row.probability;
    else buckets[2] += row.probability;
  }
  return { scoreline: normalized, probabilities: normalize(buckets) };
}

export function predictGodmodeFootball(history, fixture, options = {}) {
  const kickoffDate = dateOnly(fixture.scheduled_at || options.targetDate);
  const prior = preTargetRows(history, kickoffDate);
  const selected = selectCompetitionRows(prior, fixture.competition);
  const rows = selected.rows.length ? selected.rows : prior;
  const league = leagueRates(rows, kickoffDate);
  const home = weightedTeamStats(rows, fixture.home_team, kickoffDate);
  const away = weightedTeamStats(rows, fixture.away_team, kickoffDate);
  const homeAttack = home.scored / Math.max(0.2, league.home);
  const awayDefense = away.conceded / Math.max(0.2, league.home);
  const awayAttack = away.scored / Math.max(0.2, league.away);
  const homeDefense = home.conceded / Math.max(0.2, league.away);
  const homeLambda = Math.max(0.08, league.home * homeAttack * awayDefense);
  const awayLambda = Math.max(0.08, league.away * awayAttack * homeDefense);
  const distribution = scoreline(homeLambda, awayLambda);
  const effectiveSample = Math.min(home.matches, away.matches, league.weight);
  return {
    model: GODMODE_FOOTBALL_MODEL,
    probabilities: distribution.probabilities,
    scoreline: distribution.scoreline,
    expected_goals: { home: homeLambda, away: awayLambda },
    uncertainty: Math.min(1, 1 / Math.sqrt(1 + Math.max(0, effectiveSample))),
    sample_size: prior.length,
    competition_rows: selected.support,
    competition_mode: selected.mode,
    data_cutoff: kickoffDate,
    status: "draft",
    decision: "NO BET",
    calibrated: false,
  };
}
