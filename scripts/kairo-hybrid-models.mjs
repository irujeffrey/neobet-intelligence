// KAIRO Hybrid Model Lab — challenger-only probability engines.
// These functions are deterministic and use only completed matches dated before
// the target fixture. They are not calibrated or approved for public picks.

export const KAIRO_MODEL_VERSION = "1.0.1";
export const KAIRO_FOOTBALL_MODEL_ID = "kairo-dixon-coles-elo-challenger-1-0-1";
export const KAIRO_BASKETBALL_MODEL_ID = "kairo-margin-elo-challenger-1-0-1";

const HALF_LIFE_DAYS = 730;
const SHRINKAGE_MATCHES = 8;
const MAX_GOALS = 15;
const ELO_K = 20;
const ELO_SCALE = 400;
const FOOTBALL_HOME_ADVANTAGE = 60;
const FOOTBALL_ELO_BLEND = 0.25;
const DIXON_COLES_RHO = -0.08;
const BASKETBALL_HOME_ADVANTAGE = 65;
const BASKETBALL_SEASON_CARRYOVER = 0.75;

function teamKey(value) {
  return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim()
    .replace(/\b(fc|afc|cf|sc|ac)\b/g, "").replace(/\s+/g, " ").trim();
}

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function dateOnly(value) {
  const date = String(value ?? "").slice(0, 10);
  return validDate(date) ? date : null;
}

function sigmoid(value) {
  if (value >= 0) return 1 / (1 + Math.exp(-value));
  const exp = Math.exp(value);
  return exp / (1 + exp);
}

function normalize(values) {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (!Number.isFinite(total) || total <= 0 || values.some((value) => !Number.isFinite(value) || value < 0)) {
    return values.map(() => 1 / values.length);
  }
  return values.map((value) => value / total);
}

function poisson(lambda) {
  const rate = Math.max(0.05, Math.min(6, lambda));
  const values = [Math.exp(-rate)];
  for (let goals = 1; goals <= MAX_GOALS; goals += 1) values.push(values[goals - 1] * rate / goals);
  return normalize(values);
}

function dixonColesFactor(homeGoals, awayGoals, homeRate, awayRate) {
  const rho = DIXON_COLES_RHO;
  if (homeGoals === 0 && awayGoals === 0) return Math.max(0.05, 1 - homeRate * awayRate * rho);
  if (homeGoals === 0 && awayGoals === 1) return Math.max(0.05, 1 + homeRate * rho);
  if (homeGoals === 1 && awayGoals === 0) return Math.max(0.05, 1 + awayRate * rho);
  if (homeGoals === 1 && awayGoals === 1) return Math.max(0.05, 1 - rho);
  return 1;
}

function footballHistoryStats(history, targetDate) {
  const rows = history.filter((match) =>
    validDate(match.match_date) && match.match_date.slice(0, 10) < targetDate &&
    typeof match.home_team === "string" && typeof match.away_team === "string" &&
    teamKey(match.home_team) && teamKey(match.away_team) && teamKey(match.home_team) !== teamKey(match.away_team) &&
    Number.isInteger(match.home_goals) && match.home_goals >= 0 &&
    Number.isInteger(match.away_goals) && match.away_goals >= 0
  ).sort((a, b) => a.match_date.localeCompare(b.match_date));

  const teams = new Map();
  const ratings = new Map();
  let homeGoals = 0;
  let awayGoals = 0;
  let totalWeight = 0;
  let drawWeight = 0;
  const getTeam = (name) => {
    const key = teamKey(name);
    if (!teams.has(key)) teams.set(key, { hw: 0, hs: 0, hc: 0, aw: 0, as: 0, ac: 0 });
    return teams.get(key);
  };
  const getRating = (name) => ratings.get(teamKey(name)) ?? 1500;
  const targetMs = Date.parse(`${targetDate}T00:00:00.000Z`);

  for (const match of rows) {
    const ageDays = Math.max(0, (targetMs - Date.parse(`${match.match_date.slice(0, 10)}T00:00:00.000Z`)) / 86400000);
    const weight = Math.exp(-Math.LN2 * ageDays / HALF_LIFE_DAYS);
    const home = getTeam(match.home_team);
    const away = getTeam(match.away_team);
    homeGoals += match.home_goals * weight;
    awayGoals += match.away_goals * weight;
    totalWeight += weight;
    home.hw += weight; home.hs += match.home_goals * weight; home.hc += match.away_goals * weight;
    away.aw += weight; away.as += match.away_goals * weight; away.ac += match.home_goals * weight;
    if (match.home_goals === match.away_goals) drawWeight += weight;

    const homeRating = getRating(match.home_team);
    const awayRating = getRating(match.away_team);
    const expected = sigmoid(Math.LN10 * (homeRating - awayRating + FOOTBALL_HOME_ADVANTAGE) / ELO_SCALE);
    const actual = match.home_goals > match.away_goals ? 1 : match.home_goals === match.away_goals ? 0.5 : 0;
    const delta = ELO_K * (actual - expected);
    ratings.set(teamKey(match.home_team), homeRating + delta);
    ratings.set(teamKey(match.away_team), awayRating - delta);
  }

  if (!totalWeight) return null;
  return {
    teams, ratings,
    averageHomeGoals: homeGoals / totalWeight,
    averageAwayGoals: awayGoals / totalWeight,
    drawRate: drawWeight / totalWeight,
    matches: rows.length,
  };
}

// The evaluator supplies an immutable history array for many fixtures on the same date.
const footballStatsCache = new WeakMap();

function cachedFootballHistoryStats(history, targetDate) {
  let byDate = footballStatsCache.get(history);
  if (!byDate) {
    byDate = new Map();
    footballStatsCache.set(history, byDate);
  }
  if (!byDate.has(targetDate)) byDate.set(targetDate, footballHistoryStats(history, targetDate));
  return byDate.get(targetDate);
}

function shrunkRate(team, weightKey, valueKey, prior) {
  if (!team) return prior;
  return (team[valueKey] + SHRINKAGE_MATCHES * prior) / (team[weightKey] + SHRINKAGE_MATCHES);
}

export function predictFootball1X2(history, fixture) {
  const targetDate = String(fixture?.scheduled_at ?? fixture?.match_date ?? "").slice(0, 10);
  if (!validDate(targetDate) || !fixture?.home_team || !fixture?.away_team ||
      !teamKey(fixture.home_team) || !teamKey(fixture.away_team) ||
      teamKey(fixture.home_team) === teamKey(fixture.away_team)) {
    throw new Error("A valid target date and both team names are required.");
  }
  const sourceHistory = Array.isArray(history) ? history : [];\n  const stats = cachedFootballHistoryStats(sourceHistory, targetDate);
  if (!stats) return {
    model_id: KAIRO_FOOTBALL_MODEL_ID, model_version: KAIRO_MODEL_VERSION,
    status: "INSUFFICIENT_HISTORY", calibrated: false, probabilities: null, history_matches: 0,
  };

  const home = stats.teams.get(teamKey(fixture.home_team));
  const away = stats.teams.get(teamKey(fixture.away_team));
  const homeAttack = shrunkRate(home, "hw", "hs", stats.averageHomeGoals) / stats.averageHomeGoals;
  const homeDefence = shrunkRate(home, "hw", "hc", stats.averageAwayGoals) / stats.averageAwayGoals;
  const awayAttack = shrunkRate(away, "aw", "as", stats.averageAwayGoals) / stats.averageAwayGoals;
  const awayDefence = shrunkRate(away, "aw", "ac", stats.averageHomeGoals) / stats.averageHomeGoals;
  const expectedHomeGoals = Math.max(0.05, Math.min(6, stats.averageHomeGoals * homeAttack * awayDefence));
  const expectedAwayGoals = Math.max(0.05, Math.min(6, stats.averageAwayGoals * awayAttack * homeDefence));
  const homeScores = poisson(expectedHomeGoals);
  const awayScores = poisson(expectedAwayGoals);
  const scoreline = [0, 0, 0];

  for (let h = 0; h <= MAX_GOALS; h += 1) {
    for (let a = 0; a <= MAX_GOALS; a += 1) {
      const correction = dixonColesFactor(h, a, expectedHomeGoals, expectedAwayGoals);
      scoreline[h > a ? 0 : h === a ? 1 : 2] += homeScores[h] * awayScores[a] * correction;
    }
  }
  const poissonProbabilities = normalize(scoreline);
  const homeRating = stats.ratings.get(teamKey(fixture.home_team)) ?? 1500;
  const awayRating = stats.ratings.get(teamKey(fixture.away_team)) ?? 1500;
  const eloHome = sigmoid(Math.LN10 * (homeRating - awayRating + FOOTBALL_HOME_ADVANTAGE) / ELO_SCALE);
  const eloDraw = Math.max(0.05, Math.min(0.55, stats.drawRate));
  const eloProbabilities = [(1 - eloDraw) * eloHome, eloDraw, (1 - eloDraw) * (1 - eloHome)];
  const probabilities = normalize(poissonProbabilities.map((value, index) =>
    (1 - FOOTBALL_ELO_BLEND) * value + FOOTBALL_ELO_BLEND * eloProbabilities[index]
  ));

  return {
    model_id: KAIRO_FOOTBALL_MODEL_ID, model_version: KAIRO_MODEL_VERSION,
    status: "EXPERIMENTAL_CHALLENGER", calibrated: false,
    probabilities: { home: probabilities[0], draw: probabilities[1], away: probabilities[2] },
    expected_goals: { home: expectedHomeGoals, away: expectedAwayGoals },
    history_matches: stats.matches, data_cutoff: targetDate,
    decision: "NO_BET",
  };
}

function basketballRatings(history, targetDate) {
  const rows = history.filter((game) => {
    const date = dateOnly(game.game_date ?? game.match_date ?? game.scheduled_at);
    return date && date < targetDate && game.home_team && game.away_team &&
      teamKey(game.home_team) && teamKey(game.away_team) &&
      Number.isFinite(Number(game.home_score)) && Number.isFinite(Number(game.away_score)) &&
      Number(game.home_score) !== Number(game.away_score);
  }).sort((a, b) => dateOnly(a.game_date ?? a.match_date ?? a.scheduled_at)
    .localeCompare(dateOnly(b.game_date ?? b.match_date ?? b.scheduled_at)));

  const ratings = new Map();
  let previousSeason = null;
  const byDate = new Map();
  for (const game of rows) {
    const date = String(game.game_date ?? game.match_date ?? game.scheduled_at).slice(0, 10);
    if (!byDate.has(date)) byDate.set(date, []);
    byDate.get(date).push(game);
  }

  for (const [date, games] of byDate) {
    const season = games[0]?.season ?? null;
    if (season && previousSeason && season !== previousSeason) {
      for (const [team, rating] of ratings) ratings.set(team, 1500 + (rating - 1500) * BASKETBALL_SEASON_CARRYOVER);
    }
    if (season) previousSeason = season;

    const deltas = new Map();
    for (const game of games) {
      const homeKey = teamKey(game.home_team);
      const awayKey = teamKey(game.away_team);
      const homeRating = ratings.get(homeKey) ?? 1500;
      const awayRating = ratings.get(awayKey) ?? 1500;
      const margin = Math.abs(Number(game.home_score) - Number(game.away_score));
      const adjustedDifference = homeRating - awayRating + BASKETBALL_HOME_ADVANTAGE;
      const expected = sigmoid(Math.LN10 * adjustedDifference / ELO_SCALE);
      const actual = Number(game.home_score) > Number(game.away_score) ? 1 : 0;
      const movMultiplier = Math.log1p(margin) * (2.2 / (2.2 + 0.001 * Math.abs(adjustedDifference)));
      const delta = ELO_K * movMultiplier * (actual - expected);
      deltas.set(homeKey, (deltas.get(homeKey) ?? 0) + delta);
      deltas.set(awayKey, (deltas.get(awayKey) ?? 0) - delta);
    }
    for (const [team, delta] of deltas) ratings.set(team, (ratings.get(team) ?? 1500) + delta);
  }
  return { ratings, matches: rows.length };
}

export function predictBasketballMoneyline(history, fixture) {
  const targetDate = String(fixture?.scheduled_at ?? fixture?.game_date ?? fixture?.match_date ?? "").slice(0, 10);
  if (!validDate(targetDate) || !fixture?.home_team || !fixture?.away_team) {
    throw new Error("A valid target date and both team names are required.");
  }
  const state = basketballRatings(Array.isArray(history) ? history : [], targetDate);
  const homeRating = state.ratings.get(teamKey(fixture.home_team)) ?? 1500;
  const awayRating = state.ratings.get(teamKey(fixture.away_team)) ?? 1500;
  const probability = sigmoid(Math.LN10 * (homeRating - awayRating + BASKETBALL_HOME_ADVANTAGE) / ELO_SCALE);
  return {
    model_id: KAIRO_BASKETBALL_MODEL_ID, model_version: KAIRO_MODEL_VERSION,
    status: state.matches ? "EXPERIMENTAL_CHALLENGER" : "INSUFFICIENT_HISTORY",
    calibrated: false, probability: state.matches ? probability : null,
    home_rating: homeRating, away_rating: awayRating, history_games: state.matches,
    data_cutoff: targetDate, decision: "NO_BET",
  };
}
