import { features, normalize, poisson1x2, eloRatings, outcome } from "../football-features.mjs";
import { KAIRO_MODELS } from "./registry.mjs";

const soft = (home, draw, away) => normalize([Math.exp(home), Math.exp(draw), Math.exp(away)]);
function bayesian(rows, f, targetDate) {
  const cutoff = targetDate || f.targetDate || "9999-12-31";
  const prior = rows.filter((row) => String(row.match_date).slice(0, 10) < cutoff).sort((a, b) => String(a.match_date).localeCompare(String(b.match_date)));
  const state = new Map(); const processVariance = 0.04; const observationVariance = 1.2;
  const get = (team) => state.get(team) || { mean: 0, variance: 1.5 };
  for (const row of prior) {
    const home = get(row.home_team); const away = get(row.away_team);
    const innovation = (Number(row.home_goals) - Number(row.away_goals)) - (home.mean + 0.25) + away.mean;
    const variance = home.variance + away.variance + observationVariance;
    const gainHome = home.variance / variance; const gainAway = away.variance / variance;
    state.set(row.home_team, { mean: home.mean + gainHome * innovation, variance: Math.max(0.01, (1 - gainHome) * home.variance + processVariance) });
    state.set(row.away_team, { mean: away.mean - gainAway * innovation, variance: Math.max(0.01, (1 - gainAway) * away.variance + processVariance) });
  }
  const home = get(f.homeTeam); const away = get(f.awayTeam); const mean = home.mean - away.mean + 0.25;
  const uncertainty = Math.sqrt(home.variance + away.variance);
  const drawLogit = Math.max(-1, Math.min(1, f.drawRate - 1 / 3)) - 0.12 * Math.min(2, uncertainty);
  return { probabilities: soft(mean / Math.max(0.5, uncertainty), drawLogit, -mean / Math.max(0.5, uncertainty)), uncertainty };
}
function markov(rows, f, targetDate) {
  const cutoff = targetDate || f.targetDate || "9999-12-31";
  const prior = rows.filter((row) => String(row.match_date).slice(0, 10) < cutoff)
    .filter((row) => row.home_team === f.homeTeam || row.away_team === f.homeTeam)
    .sort((a, b) => String(a.match_date).localeCompare(String(b.match_date))).slice(-24);
  const states = ["home", "draw", "away"]; const matrix = states.map(() => states.map(() => 1)); let previous = null;
  for (const row of prior) {
    const current = outcome(Number(row.home_goals), Number(row.away_goals));
    if (previous) matrix[states.indexOf(previous)][states.indexOf(current)] += 1;
    previous = current;
  }
  const distribution = previous ? matrix[states.indexOf(previous)].map((value) => value / matrix[states.indexOf(previous)].reduce((sum, item) => sum + item, 0)) : [1 / 3, 1 / 3, 1 / 3];
  return { home: distribution[0], draw: distribution[1], away: distribution[2], transition_state: previous };
}
function gp(rows, f, targetDate) {
  const prior = priorRows(rows, targetDate);
  const observations = prior.slice(-48).map((row) => {
    const homeGoals = Number(row.home_goals); const awayGoals = Number(row.away_goals);
    const difference = homeGoals - awayGoals;
    const total = homeGoals + awayGoals;
    const similarity = Math.exp(-((difference - f.goalDiff) ** 2 + (total - (f.homeGoals + f.awayGoals)) ** 2) / 6);
    return { similarity, result: outcome(homeGoals, awayGoals) };
  });
  const weighted = [1, 1, 1];
  let weightTotal = 3;
  for (const observation of observations) {
    weighted[["home", "draw", "away"].indexOf(observation.result)] += observation.similarity;
    weightTotal += observation.similarity;
  }
  const probabilities = normalize(weighted);
  return { probabilities, uncertainty: 1 / Math.max(1, weightTotal), kernel_observations: observations.length };
}
function negativeBinomialScoreline(homeMean, awayMean, dispersion, maxGoals = 8) {
  const factorial = (n) => n < 2 ? 1 : Array.from({ length: n }, (_, i) => i + 1).reduce((a, b) => a * b, 1);
  const pmf = (mean, goals) => {
    const r = dispersion;
    const numerator = Array.from({ length: goals }, (_, i) => r + i).reduce((product, value) => product * value, 1);
    const p = r / (r + mean);
    return (numerator / factorial(goals)) * (p ** r) * ((1 - p) ** goals);
  };
  const raw = [];
  for (let home = 0; home <= maxGoals; home += 1) for (let away = 0; away <= maxGoals; away += 1) {
    raw.push({ home, away, probability: pmf(homeMean, home) * pmf(awayMean, away) });
  }
  const mass = raw.reduce((sum, row) => sum + row.probability, 0);
  const scoreline = raw.map((row) => ({ ...row, probability: row.probability / mass }));
  const buckets = [0, 0, 0];
  for (const row of scoreline) {
    if (row.home > row.away) buckets[0] += row.probability;
    else if (row.home === row.away) buckets[1] += row.probability;
    else buckets[2] += row.probability;
  }
  return { probabilities: normalize(buckets), scoreline };
}
function negbin(f) {
  const homeMean = Math.max(0.25, f.homeGoals + f.home.scored * 0.2);
  const awayMean = Math.max(0.2, f.awayGoals + f.away.scored * 0.15);
  const dispersion = Math.max(1.2, 8 / Math.max(2, f.home.matches + f.away.matches));
  return negativeBinomialScoreline(homeMean, awayMean, dispersion);
}
function skellamDistribution(f) {
  // If home and away goals are independent Poisson variables, their
  // difference is Skellam-distributed. Build the finite joint grid once so
  // the difference probabilities and the 1X2 buckets remain consistent.
  const homeMean = Math.max(0.2, f.homeGoals + f.goalDiff * 0.12);
  const awayMean = Math.max(0.2, f.awayGoals - f.goalDiff * 0.08);
  return poisson1x2(homeMean, awayMean);
}
function skellam(f) { return skellamDistribution(f).probabilities; }
function priorRows(rows, targetDate) {
  const cutoff = targetDate || "9999-12-31";
  return rows.filter((row) => String(row.match_date).slice(0, 10) < cutoff)
    .sort((a, b) => String(a.match_date).localeCompare(String(b.match_date)));
}
function hmm(rows, f, targetDate) {
  const recent = priorRows(rows, targetDate).slice(-24);
  if (!recent.length) return { probabilities: poisson1x2(Math.max(0.2, f.homeGoals), Math.max(0.2, f.awayGoals)).probabilities, regime_state: "low" };
  // Two-state filtering approximation: low/high scoring regimes with a
  // Laplace-smoothed transition matrix and Bernoulli score-count emissions.
  const transition = [[8, 2], [2, 8]];
  let posterior = [0.5, 0.5];
  for (let index = 0; index < recent.length; index += 1) {
    const row = recent[index];
    const totalGoals = Number(row.home_goals) + Number(row.away_goals);
    const high = totalGoals >= 3 ? 1 : 0;
    const prediction = [0, 0];
    for (let state = 0; state < 2; state += 1) {
      prediction[state] = posterior[0] * transition[0][state] / 10 + posterior[1] * transition[1][state] / 10;
    }
    const emissions = high ? [0.2, 0.8] : [0.8, 0.2];
    const weighted = prediction.map((value, state) => value * emissions[state]);
    const total = weighted.reduce((sum, value) => sum + value, 0);
    posterior = weighted.map((value) => value / total);
  }
  const low = poisson1x2(Math.max(0.2, f.homeGoals * 0.8 + f.goalDiff * 0.1), Math.max(0.2, f.awayGoals * 0.8 - f.goalDiff * 0.1)).probabilities;
  const high = poisson1x2(Math.max(0.2, f.homeGoals * 1.2 + f.goalDiff * 0.1), Math.max(0.2, f.awayGoals * 1.2 - f.goalDiff * 0.1)).probabilities;
  return {
    probabilities: { home: posterior[0] * low.home + posterior[1] * high.home, draw: posterior[0] * low.draw + posterior[1] * high.draw, away: posterior[0] * low.away + posterior[1] * high.away },
    regime_state: posterior[1] >= posterior[0] ? "high" : "low",
  };
}
function graph(rows, f, targetDate) {
  const ratings = eloRatings(priorRows(rows, targetDate));
  const h = ratings.get(f.homeTeam) ?? 1500; const a = ratings.get(f.awayTeam) ?? 1500; const edge = (h - a) / 400;
  return { probabilities: soft(edge + 0.35, f.drawRate, -edge), graph_cutoff: targetDate || f.targetDate || null };
}
function temporal(rows, f, targetDate) {
  const recent = priorRows(rows || [], targetDate).slice(-12);
  let decayed = 0; let mass = 0;
  recent.forEach((row, index) => {
    const weight = Math.exp((index - recent.length + 1) / 4);
    decayed += weight * (Number(row.home_goals) - Number(row.away_goals)); mass += weight;
  });
  const recentSignal = mass ? decayed / mass / 3 : 0;
  const gate = 1 / (1 + Math.exp(-3 * f.sample / (f.sample + 50)));
  const fused = gate * f.formDiff + (1 - gate) * (f.goalDiff / 3) + 0.25 * recentSignal;
  return soft(fused + 0.25, f.drawRate, -fused);
}
function survival(rows, f) {
  const homeHazard = Math.max(0.1, f.home.scored + 0.25) / Math.max(0.2, f.away.conceded);
  const awayHazard = Math.max(0.1, f.away.scored) / Math.max(0.2, f.home.conceded + 0.25);
  const exposure = Math.max(0.2, homeHazard + awayHazard);
  const homeEvent = (homeHazard / exposure) * (1 - Math.exp(-exposure));
  const awayEvent = (awayHazard / exposure) * (1 - Math.exp(-exposure));
  return normalize([homeEvent, Math.exp(-exposure), awayEvent]);
}
function regime(rows, f, targetDate) {
  const recent = priorRows(rows || [], targetDate).slice(-24);
  const totals = recent.map((row) => Number(row.home_goals) + Number(row.away_goals));
  const mean = totals.length ? totals.reduce((sum, value) => sum + value, 0) / totals.length : 2.4;
  const variance = totals.length ? totals.reduce((sum, value) => sum + (value - mean) ** 2, 0) / totals.length : 1;
  const highWeight = Math.max(0, Math.min(1, (mean - 2.1) / 1.8 + (variance - 1.3) / 6));
  const low = poisson1x2(1.05, 0.95).probabilities;
  const high = poisson1x2(Math.max(0.2, 1.8 + f.goalDiff * 0.1), Math.max(0.2, 1.4 - f.goalDiff * 0.1)).probabilities;
  return { probabilities: normalize([low.home * (1 - highWeight) + high.home * highWeight, low.draw * (1 - highWeight) + high.draw * highWeight, low.away * (1 - highWeight) + high.away * highWeight]), regime_weight: highWeight };
}

export function predictKairo(model, rows, homeTeam, awayTeam, targetDate) {
  const f = features(rows, homeTeam, awayTeam, targetDate);
  const implementations = [bayesian, markov, gp, negbin, skellam, hmm, graph, temporal, survival, regime];
  const index = KAIRO_MODELS.findIndex((entry) => entry.id === model.id);
  const probabilities = [0, 1, 2, 5, 6, 7, 8, 9].includes(index) ? implementations[index](rows, f, targetDate) : implementations[index](f);
  return { model, probabilities: probabilities.probabilities ?? probabilities, sample_size: f.sample, data_cutoff: targetDate, uncertainty: probabilities.uncertainty ?? null, transition_state: probabilities.transition_state ?? null, regime_state: probabilities.regime_state ?? null, regime_weight: probabilities.regime_weight ?? null, graph_cutoff: probabilities.graph_cutoff ?? null, kernel_observations: probabilities.kernel_observations ?? null, scoreline: index === 3 ? probabilities.scoreline : index === 4 ? skellamDistribution(f).scoreline : null, status: "draft", decision: "no_bet", calibrated: false, data_requirements_met: f.sample > 0 };
}
