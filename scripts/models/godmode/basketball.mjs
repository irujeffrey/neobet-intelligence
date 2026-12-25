const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const dateOnly = (value) => String(value || "").slice(0, 10);
const daysBetween = (from, to) => Math.max(0, (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
export const GODMODE_BASKETBALL_MODEL = {
  id: "godmode-basketball-net-rating-1-0-0",
  sport: "basketball",
  name: "godmode-basketball-net-rating",
  version: "1.0.0",
  family: "time_weighted_margin_normal",
};

function normalCdf(value) {
  const sign = value < 0 ? -1 : 1;
  const x = Math.abs(value) / Math.sqrt(2);
  const t = 1 / (1 + 0.3275911 * x);
  const erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return 0.5 * (1 + sign * erf);
}

function priorRows(history, kickoffDate) {
  return history.filter((row) => dateOnly(row.scheduled_at) < kickoffDate && row.status === "finished" && Number.isInteger(Number(row.home_score)) && Number.isInteger(Number(row.away_score)) && Number(row.home_score) !== Number(row.away_score))
    .sort((a, b) => dateOnly(a.scheduled_at).localeCompare(dateOnly(b.scheduled_at)));
}

function selectCompetitionRows(rows, competition) {
  const matches = rows.filter((row) => row.competition === competition);
  return matches.length >= 20 ? { rows: matches, mode: "competition", support: matches.length } : { rows, mode: "global_fallback", support: matches.length };
}

function teamStats(rows, team, cutoff) {
  const priorStrength = 4;
  let weight = 0; let scored = 0; let conceded = 0; let margin = 0;
  for (const row of rows) {
    if (row.home_team !== team && row.away_team !== team) continue;
    const home = row.home_team === team;
    const pointsFor = finite(home ? row.home_score : row.away_score);
    const pointsAgainst = finite(home ? row.away_score : row.home_score);
    const decay = Math.exp(-0.55 * daysBetween(dateOnly(row.scheduled_at), cutoff) / 365);
    weight += decay; scored += decay * pointsFor; conceded += decay * pointsAgainst; margin += decay * (pointsFor - pointsAgainst);
  }
  return { weight, scored: (108 * priorStrength + scored) / (priorStrength + weight), conceded: (108 * priorStrength + conceded) / (priorStrength + weight), margin: (0 * priorStrength + margin) / (priorStrength + weight) };
}

function leagueStats(rows, cutoff) {
  let weight = 0; let homeScore = 0; let awayScore = 0; let margin = 0; let variance = 0;
  for (const row of rows) {
    const home = finite(row.home_score); const away = finite(row.away_score); const decay = Math.exp(-0.55 * daysBetween(dateOnly(row.scheduled_at), cutoff) / 365); const difference = home - away;
    weight += decay; homeScore += decay * home; awayScore += decay * away; margin += decay * difference;
  }
  const homeAverage = (108 * 4 + homeScore) / (4 + weight); const awayAverage = (108 * 4 + awayScore) / (4 + weight); const homeMargin = margin / Math.max(1, weight);
  for (const row of rows) { const difference = finite(row.home_score) - finite(row.away_score); variance += (difference - homeMargin) ** 2; }
  return { weight, homeAverage, awayAverage, homeMargin, standardDeviation: Math.max(8, Math.sqrt(variance / Math.max(1, rows.length))) };
}

export function predictGodmodeBasketball(history, fixture, options = {}) {
  const kickoffDate = dateOnly(fixture.scheduled_at || options.targetDate);
  const prior = priorRows(history, kickoffDate);
  const selected = selectCompetitionRows(prior, fixture.competition);
  const rows = selected.rows.length ? selected.rows : prior;
  const league = leagueStats(rows, kickoffDate);
  const home = teamStats(rows, fixture.home_team, kickoffDate); const away = teamStats(rows, fixture.away_team, kickoffDate);
  const expectedMargin = league.homeMargin + (home.margin - away.margin) * 0.5;
  const standardDeviation = league.standardDeviation * (1 + 1 / Math.sqrt(1 + Math.min(home.weight, away.weight)));
  const homeProbability = Math.min(1 - 1e-9, Math.max(1e-9, 1 - normalCdf(-expectedMargin / standardDeviation)));
  const expectedTotal = Math.max(80, home.scored * 0.5 + away.scored * 0.5 + home.conceded * 0.25 + away.conceded * 0.25);
  return {
    model: GODMODE_BASKETBALL_MODEL,
    probabilities: { home: homeProbability, away: 1 - homeProbability },
    expected_score: { home: Math.max(0, expectedTotal / 2 + expectedMargin / 2), away: Math.max(0, expectedTotal / 2 - expectedMargin / 2) },
    margin_distribution: Array.from({ length: 121 }, (_, index) => { const margin = index - 60; return { margin, probability: Math.exp(-0.5 * ((margin - expectedMargin) / standardDeviation) ** 2) }; }).map((row, _, all) => ({ ...row, probability: row.probability / all.reduce((sum, item) => sum + item.probability, 0) })),
    overtime_risk: Math.min(1, Math.max(0, 1 - normalCdf(3 / standardDeviation) + normalCdf(-3 / standardDeviation))),
    uncertainty: Math.min(1, 1 / Math.sqrt(1 + Math.min(home.weight, away.weight))),
    sample_size: prior.length,
    competition_rows: selected.support,
    competition_mode: selected.mode,
    data_cutoff: kickoffDate,
    status: "draft",
    decision: "NO BET",
    calibrated: false,
  };
}
