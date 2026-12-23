import { features, normalize, poisson1x2, eloRatings, sigmoid } from "../football-features.mjs";
import { NEOBET_MODELS } from "./registry.mjs";

const score = (f, h, d, a) => normalize([Math.exp(h), Math.exp(d), Math.exp(a)]);
const base = (f) => ({ home: f.homeGoals + 0.25 + f.goalDiff * 0.18, away: f.awayGoals - f.goalDiff * 0.08 });

function boosted(f) { return score(f, 0.7 * f.formDiff + 0.35 * f.attackDiff, -0.5 * Math.abs(f.goalDiff) - 0.2 * f.sample / (f.sample + 50), -0.7 * f.formDiff - 0.3 * f.attackDiff); }
function leafwise(f) { return score(f, 0.8 * Math.tanh(f.goalDiff) + 0.25 * (f.home.matches > 8), -0.4 * Math.abs(f.formDiff), -0.8 * Math.tanh(f.goalDiff) + 0.15 * f.defenseDiff); }
function ordered(f) { return score(f, 1.1 * (f.home.pointsRate - 0.5) + 0.2 * f.home.scored, -0.7 * Math.abs(f.formDiff) + 0.8 * f.drawRate, 1.1 * (f.away.pointsRate - 0.5) + 0.2 * f.away.scored); }
function forest(f) { const votes = [f.formDiff, f.goalDiff / 2, f.attackDiff, f.home.winRate - f.away.winRate, f.home.pointsRate - f.away.pointsRate]; const home = votes.filter((v) => v > 0.03).length / votes.length; const away = votes.filter((v) => v < -0.03).length / votes.length; return normalize([0.25 + home, 0.25 + f.drawRate, 0.25 + away]); }
function bayesian(f) { const shrink = (rate, n) => (rate * n + 1) / (n + 3); return score(f, 1.3 * (shrink(f.home.pointsRate, f.home.matches) - shrink(f.away.pointsRate, f.away.matches)) + 0.25, 0.8 * f.drawRate, 1.3 * (shrink(f.away.pointsRate, f.away.matches) - shrink(f.home.pointsRate, f.home.matches))); }
function convolution(f) { const seq = [f.formDiff, f.goalDiff, f.attackDiff, f.defenseDiff]; const conv = seq.slice(0, 2).reduce((s, v, i) => s + v * [0.7, 0.3][i], 0) + seq.slice(2).reduce((s, v) => s + v * 0.15, 0); return score(f, conv + 0.3, f.drawRate - Math.abs(conv) * 0.2, -conv); }
function recurrent(f) { let state = 0; for (const value of [f.formDiff, f.goalDiff / 3, f.attackDiff / 2, f.defenseDiff / 2]) state = Math.tanh(0.65 * state + 0.35 * value); return score(f, state + 0.25, f.drawRate - Math.abs(state) * 0.2, -state); }
function attention(f) { const values = [f.formDiff, f.goalDiff / 2, f.attackDiff, f.defenseDiff]; const weights = values.map((v) => Math.exp(v)); const sum = weights.reduce((a, b) => a + b, 0); const context = values.reduce((s, v, i) => s + v * weights[i], 0) / sum; return score(f, context + 0.2, f.drawRate, -context); }
function bivariateDistribution(f, maxGoals = 8) {
  const lambdaHome = Math.max(0.2, base(f).home);
  const lambdaAway = Math.max(0.2, base(f).away);
  const shared = Math.min(0.25, 0.08 + Math.abs(f.drawRate - 1 / 3) * 0.5);
  const factorial = (n) => n < 2 ? 1 : Array.from({ length: n }, (_, i) => i + 1).reduce((a, b) => a * b, 1);
  const raw = [];
  for (let home = 0; home <= maxGoals; home += 1) for (let away = 0; away <= maxGoals; away += 1) {
    let sum = 0;
    for (let common = 0; common <= Math.min(home, away); common += 1) {
      sum += (lambdaHome ** (home - common) / factorial(home - common))
        * (lambdaAway ** (away - common) / factorial(away - common))
        * (shared ** common / factorial(common));
    }
    raw.push({ home, away, probability: Math.exp(-(lambdaHome + lambdaAway + shared)) * sum });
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
function bivariate(f) { return bivariateDistribution(f).probabilities; }
const baseImplementations = [boosted, leafwise, ordered, forest, bayesian, convolution, recurrent, attention, bivariate];
const actualOutcome = (row) => Number(row.home_goals) > Number(row.away_goals) ? "home" : Number(row.home_goals) < Number(row.away_goals) ? "away" : "draw";
export const OOS_VALIDATION_WINDOW = 120;
const oosWeightCache = new Map();

// Learn weights from walk-forward predictions made strictly before each validation match.
// This deliberately uses raw completed scores only; it never reads prediction rows.
function oosWeights(rows, targetDate) {
  const eligibleRows = rows.filter((row) => String(row.match_date).slice(0, 10) < targetDate).sort((a, b) => String(a.match_date).localeCompare(String(b.match_date)));
  const orderedRows = eligibleRows.slice(-OOS_VALIDATION_WINDOW);
  const cacheKey = `${orderedRows.length}:${orderedRows[0]?.match_date || "none"}:${orderedRows.at(-1)?.match_date || "none"}:${targetDate}`;
  if (oosWeightCache.has(cacheKey)) return oosWeightCache.get(cacheKey);
  const losses = Array.from({ length: baseImplementations.length }, () => []);
  for (let index = 3; index < orderedRows.length; index += 1) {
    const validation = orderedRows[index];
    const prior = orderedRows.slice(0, index);
    const validationFeatures = features(prior, validation.home_team, validation.away_team, String(validation.match_date).slice(0, 10));
    if (!validationFeatures.sample) continue;
    const actual = actualOutcome(validation);
    for (let modelIndex = 0; modelIndex < baseImplementations.length; modelIndex += 1) {
      const probabilities = baseImplementations[modelIndex](validationFeatures, prior);
      losses[modelIndex].push((probabilities.home - (actual === "home" ? 1 : 0)) ** 2 + (probabilities.draw - (actual === "draw" ? 1 : 0)) ** 2 + (probabilities.away - (actual === "away" ? 1 : 0)) ** 2);
    }
  }
  const weights = losses.map((values) => values.length ? 1 / (0.001 + values.reduce((sum, value) => sum + value, 0) / values.length) : 1);
  const total = weights.reduce((sum, value) => sum + value, 0);
  const normalized = weights.map((value) => value / total);
  oosWeightCache.set(cacheKey, normalized);
  return normalized;
}

function ensemble(f, rows, targetDate) {
  const candidates = baseImplementations.map((implementation) => implementation(f, rows));
  const weights = oosWeights(rows, targetDate);
  return normalize(["home", "draw", "away"].map((outcome) => candidates.reduce((sum, probabilities, index) => sum + probabilities[outcome] * weights[index], 0)));
}

export function predictNeoBet(model, rows, homeTeam, awayTeam, targetDate) {
  const f = features(rows, homeTeam, awayTeam, targetDate);
  const implementations = [boosted, leafwise, ordered, forest, bayesian, convolution, recurrent, attention, bivariate, ensemble];
  const index = NEOBET_MODELS.findIndex((entry) => entry.id === model.id);
  const probabilities = index === 9 ? implementations[index](f, rows, targetDate) : implementations[index](f, rows);
  return { model, probabilities, sample_size: f.sample, data_cutoff: targetDate, scoreline: index === 8 ? bivariateDistribution(f).scoreline : null, status: "draft", decision: "no_bet", calibrated: false, data_requirements_met: f.sample > 0 };
}
