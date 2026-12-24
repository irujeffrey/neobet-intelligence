import { features, normalize, poisson1x2, eloRatings, sigmoid } from "../football-features.mjs";
import { NEOBET_MODELS } from "./registry.mjs";

const score = (f, h, d, a) => normalize([Math.exp(h), Math.exp(d), Math.exp(a)]);
const base = (f) => ({ home: f.homeGoals + 0.25 + f.goalDiff * 0.18, away: f.awayGoals - f.goalDiff * 0.08 });

function leafwise(f, rows = [], targetDate = "") {
  const trees = trainLeafwiseModel(rows, targetDate);
  if (!trees.length) return normalize([1, 1, 1]);
  const vector = forestFeatures(f); const logits = [0, 0, 0];
  for (const round of trees) for (let outcome = 0; outcome < 3; outcome += 1) logits[outcome] += 0.15 * leafwisePrediction(round[outcome], vector);
  return normalize(softmaxLogits(logits));
}
function ordered(f, rows = [], targetDate = "") {
  const model = trainOrderedModel(rows, targetDate);
  if (!model) return normalize([1, 1, 1]);
  const vector = orderedVector(model.counts, f.homeTeam, f.awayTeam); const logits = model.weights.map((weights) => weights.reduce((sum, value, index) => sum + value * vector[index], 0));
  return normalize(softmaxLogits(logits));
}
function bayesian(f, rows = [], targetDate = "") {
  const cutoff = targetDate || f.targetDate || "9999-12-31";
  const prior = rows.filter((row) => String(row.match_date).slice(0, 10) < cutoff)
    .sort((a, b) => String(a.match_date).localeCompare(String(b.match_date)));
  const observations = new Map();
  const add = (team, value) => {
    const current = observations.get(team) || []; current.push(value); observations.set(team, current);
  };
  for (const row of prior) {
    const homeGoals = Number(row.home_goals); const awayGoals = Number(row.away_goals);
    add(row.home_team, homeGoals - awayGoals - 0.25);
    add(row.away_team, awayGoals - homeGoals);
  }
  const all = [...observations.values()].flat();
  const hyperMean = all.length ? all.reduce((sum, value) => sum + value, 0) / all.length : 0;
  const hyperVariance = all.length ? Math.max(0.25, all.reduce((sum, value) => sum + (value - hyperMean) ** 2, 0) / all.length) : 1.5;
  const posterior = (team) => {
    const values = observations.get(team) || [];
    const observationVariance = Math.max(0.5, hyperVariance);
    const priorPrecision = 1 / hyperVariance;
    const posteriorPrecision = priorPrecision + values.length / observationVariance;
    const posteriorMean = (priorPrecision * hyperMean + values.reduce((sum, value) => sum + value, 0) / observationVariance) / posteriorPrecision;
    return { mean: posteriorMean, variance: 1 / posteriorPrecision, count: values.length };
  };
  const home = posterior(f.homeTeam); const away = posterior(f.awayTeam);
  const strength = home.mean - away.mean + 0.25;
  const uncertainty = Math.sqrt(home.variance + away.variance);
  return score(f, strength / Math.max(0.5, uncertainty), 0.8 * f.drawRate - 0.08 * uncertainty, -strength / Math.max(0.5, uncertainty));
}
function sequenceForTeams(rows, f, targetDate, limit = 8) {
  const cutoff = targetDate || f.targetDate || "9999-12-31";
  const prior = rows.filter((row) => String(row.match_date).slice(0, 10) < cutoff)
    .filter((row) => row.home_team === f.homeTeam || row.away_team === f.homeTeam || row.home_team === f.awayTeam || row.away_team === f.awayTeam)
    .sort((a, b) => String(a.match_date).localeCompare(String(b.match_date))).slice(-limit);
  return prior.map((row) => {
    const homePerspective = row.home_team === f.homeTeam || row.away_team === f.awayTeam;
    const gf = Number(homePerspective ? row.home_goals : row.away_goals);
    const ga = Number(homePerspective ? row.away_goals : row.home_goals);
    return [Math.tanh((gf - ga) / 2), gf / 3, ga / 3, homePerspective ? 1 : -1];
  });
}
function convolution(f, rows = [], targetDate = "") {
  const sequence = sequenceForTeams(rows, f, targetDate); const kernel = [0.55, -0.2, 0.1];
  const convolve = (dilation) => sequence.map((_, time) => kernel.reduce((sum, weight, offset) => {
    const token = sequence[time - offset * dilation] || [0, 0, 0, 0];
    return sum + weight * token[0];
  }, 0));
  const first = convolve(1); const second = convolve(2); const context = Math.tanh((first.at(-1) || 0) + (second.at(-1) || 0));
  return score(f, context + 0.25, f.drawRate - Math.abs(context) * 0.2, -context);
}
function recurrent(f, rows = [], targetDate = "") {
  const sequence = sequenceForTeams(rows, f, targetDate); let h = [0, 0, 0]; let c = [0, 0, 0];
  for (const token of sequence) {
    const input = token.slice(0, 3); const gates = (bias, scale) => input.map((value, index) => sigmoid(scale * value + 0.2 * h[index] + bias));
    const inputGate = gates(0.1, 0.7); const forgetGate = gates(0.2, 0.6); const outputGate = gates(0.15, 0.65);
    const candidate = input.map((value, index) => Math.tanh(0.5 * value + 0.25 * h[index]));
    c = c.map((value, index) => forgetGate[index] * value + inputGate[index] * candidate[index]);
    h = c.map((value, index) => outputGate[index] * Math.tanh(value));
  }
  const context = h.reduce((sum, value) => sum + value, 0) / 3;
  return score(f, context + 0.25, f.drawRate - Math.abs(context) * 0.2, -context);
}
function attention(f, rows = [], targetDate = "") {
  const sequence = sequenceForTeams(rows, f, targetDate); const tokens = sequence.length ? sequence : [[0, 0, 0, 0]];
  const query = tokens.at(-1).map((value, index) => value + (index === 0 ? 1 : 0));
  const scores = tokens.map((token) => token.reduce((sum, value, index) => sum + query[index] * value, 0) / 2);
  const maximum = Math.max(...scores); const weights = scores.map((value) => Math.exp(value - maximum)); const total = weights.reduce((sum, value) => sum + value, 0);
  const context = [0, 0, 0, 0].map((_, index) => weights.reduce((sum, weight, token) => sum + weight * tokens[token][index], 0) / total);
  const feedForward = context.map((value) => Math.max(0, 0.8 * value + 0.1)); const projected = feedForward.reduce((sum, value, index) => sum + value * [0.4, -0.2, 0.3, 0.1][index], 0);
  return score(f, projected + 0.2, f.drawRate, -projected);
}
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

const forestFeatures = (f) => [f.formDiff, f.goalDiff / 3, f.attackDiff, f.defenseDiff,
  f.home.pointsRate - f.away.pointsRate, f.drawRate];
const outcomeIndex = (row) => Number(row.home_goals) > Number(row.away_goals) ? 0 : Number(row.home_goals) === Number(row.away_goals) ? 1 : 2;
function fastForestFeatures(rows, index, homeTeam, awayTeam) {
  const recent = rows.slice(Math.max(0, index - 60), index);
  const stats = (team) => {
    let matches = 0; let scored = 0; let conceded = 0; let points = 0;
    for (const row of recent) {
      if (row.home_team !== team && row.away_team !== team) continue;
      const home = row.home_team === team;
      const goalsFor = Number(home ? row.home_goals : row.away_goals);
      const goalsAgainst = Number(home ? row.away_goals : row.home_goals);
      matches += 1; scored += goalsFor; conceded += goalsAgainst;
      points += goalsFor > goalsAgainst ? 3 : goalsFor === goalsAgainst ? 1 : 0;
    }
    return { matches, scored: matches ? scored / matches : 1.2, conceded: matches ? conceded / matches : 1.2,
      pointsRate: matches ? points / (3 * matches) : 1 / 3 };
  };
  const home = stats(homeTeam); const away = stats(awayTeam);
  const drawRate = recent.length ? recent.filter((row) => Number(row.home_goals) === Number(row.away_goals)).length / recent.length : 1 / 3;
  return [home.pointsRate - away.pointsRate,
    ((home.scored - home.conceded) - (away.scored - away.conceded)) / 3,
    home.scored - away.scored, away.conceded - home.conceded,
    home.pointsRate - away.pointsRate, drawRate];
}
const deterministicRandom = (seed) => {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
};
function forestTrainingRows(rows, targetDate) {
  const cutoff = targetDate || "9999-12-31";
  const history = rows.filter((row) => String(row.match_date).slice(0, 10) < cutoff)
    .sort((a, b) => String(a.match_date).localeCompare(String(b.match_date)));
  const examples = [];
  // Keep the fitted training window bounded for the edge runtime. Each row's
  // features are themselves strictly walk-forward, so this is a recent
  // chronological sample rather than a shortcut around leakage controls.
  const start = Math.max(1, history.length - 36);
  for (let index = start; index < history.length; index += 1) {
    const row = history[index];
    if (index > 0) examples.push({ x: fastForestFeatures(history, index, row.home_team, row.away_team), y: outcomeIndex(row) });
  }
  return examples;
}
function gini(samples) {
  const counts = [0, 0, 0];
  for (const sample of samples) counts[sample.y] += 1;
  const total = samples.length;
  return 1 - counts.reduce((sum, count) => sum + (count / total) ** 2, 0);
}
function trainForestTree(samples, random, depth = 0, maxDepth = 3) {
  const counts = [0, 0, 0];
  for (const sample of samples) counts[sample.y] += 1;
  if (depth >= maxDepth || samples.length < 4 || gini(samples) < 1e-9) return { counts };
  const featureCount = samples[0].x.length;
  const candidates = Array.from({ length: Math.max(2, Math.ceil(Math.sqrt(featureCount))) }, () => Math.floor(random() * featureCount));
  let best = null;
  for (const feature of new Set(candidates)) {
    const values = [...new Set(samples.map((sample) => sample.x[feature]))].sort((a, b) => a - b);
    for (let index = 1; index < values.length; index += 1) {
      const threshold = (values[index - 1] + values[index]) / 2;
      const left = samples.filter((sample) => sample.x[feature] <= threshold);
      const right = samples.filter((sample) => sample.x[feature] > threshold);
      if (left.length < 2 || right.length < 2) continue;
      const impurity = (left.length * gini(left) + right.length * gini(right)) / samples.length;
      if (!best || impurity < best.impurity) best = { feature, threshold, impurity };
    }
  }
  if (!best) return { counts };
  return {
    feature: best.feature,
    threshold: best.threshold,
    left: trainForestTree(samples.filter((sample) => sample.x[best.feature] <= best.threshold), random, depth + 1, maxDepth),
    right: trainForestTree(samples.filter((sample) => sample.x[best.feature] > best.threshold), random, depth + 1, maxDepth),
  };
}
function forestLeaf(tree, vector) {
  if (tree.counts) return tree.counts;
  return forestLeaf(vector[tree.feature] <= tree.threshold ? tree.left : tree.right, vector);
}
const forestModelCache = new WeakMap();
function trainedForest(rows, targetDate) {
  const cutoff = targetDate || "9999-12-31";
  let byCutoff = forestModelCache.get(rows);
  if (!byCutoff) { byCutoff = new Map(); forestModelCache.set(rows, byCutoff); }
  if (byCutoff.has(cutoff)) return byCutoff.get(cutoff);
  const examples = forestTrainingRows(rows, cutoff);
  if (!examples.length) { byCutoff.set(cutoff, []); return []; }
  const random = deterministicRandom(examples.length * 2654435761 + cutoff.length);
  const trees = [];
  for (let treeIndex = 0; treeIndex < 8; treeIndex += 1) {
    const bootstrap = Array.from({ length: examples.length }, () => examples[Math.floor(random() * examples.length)]);
    trees.push(trainForestTree(bootstrap, random));
  }
  byCutoff.set(cutoff, trees);
  return trees;
}
function forest(f, rows = [], targetDate = "") {
  const trees = trainedForest(rows, targetDate);
  if (!trees.length) return normalize([1, 1, 1]);
  const vector = forestFeatures(f);
  const predictions = trees.map((tree) => {
    const counts = forestLeaf(tree, vector);
    const total = counts.reduce((sum, value) => sum + value, 0);
    return counts.map((value) => (value + 1) / (total + 3));
  });
  return normalize([0, 1, 2].map((index) => predictions.reduce((sum, values) => sum + values[index], 0) / predictions.length));
}
const boostedModelCache = new WeakMap();
const softmaxLogits = (logits) => {
  const maximum = Math.max(...logits);
  const exponentials = logits.map((value) => Math.exp(value - maximum));
  const total = exponentials.reduce((sum, value) => sum + value, 0);
  return exponentials.map((value) => value / total);
};
function regressionStump(samples, targets, random) {
  let best = null;
  for (let feature = 0; feature < samples[0].x.length; feature += 1) {
    const values = [...new Set(samples.map((sample) => sample.x[feature]))].sort((a, b) => a - b);
    for (let index = 1; index < values.length; index += 1) {
      const threshold = (values[index - 1] + values[index]) / 2;
      const left = []; const right = [];
      for (let row = 0; row < samples.length; row += 1) (samples[row].x[feature] <= threshold ? left : right).push(targets[row]);
      if (!left.length || !right.length) continue;
      const leftMean = left.reduce((sum, value) => sum + value, 0) / left.length;
      const rightMean = right.reduce((sum, value) => sum + value, 0) / right.length;
      const error = left.reduce((sum, value) => sum + (value - leftMean) ** 2, 0) + right.reduce((sum, value) => sum + (value - rightMean) ** 2, 0);
      if (!best || error < best.error) best = { feature, threshold, leftMean, rightMean, error };
    }
  }
  return best || { feature: 0, threshold: 0, leftMean: 0, rightMean: 0, error: 0 };
}
function trainBoostedModel(rows, targetDate) {
  const cutoff = targetDate || "9999-12-31";
  let byCutoff = boostedModelCache.get(rows);
  if (!byCutoff) { byCutoff = new Map(); boostedModelCache.set(rows, byCutoff); }
  if (byCutoff.has(cutoff)) return byCutoff.get(cutoff);
  const samples = forestTrainingRows(rows, cutoff).slice(-24);
  if (!samples.length) { byCutoff.set(cutoff, []); return []; }
  const random = deterministicRandom(samples.length * 2246822519 + cutoff.length);
  const logits = samples.map(() => [0, 0, 0]);
  const trees = [];
  for (let round = 0; round < 4; round += 1) {
    const probabilities = logits.map(softmaxLogits);
    const roundTrees = [];
    for (let outcome = 0; outcome < 3; outcome += 1) {
      const residuals = samples.map((sample, index) => (sample.y === outcome ? 1 : 0) - probabilities[index][outcome]);
      const tree = regressionStump(samples, residuals, random);
      roundTrees.push(tree);
      for (let index = 0; index < samples.length; index += 1) logits[index][outcome] += 0.15 * (samples[index].x[tree.feature] <= tree.threshold ? tree.leftMean : tree.rightMean);
    }
    trees.push(roundTrees);
  }
  byCutoff.set(cutoff, trees);
  return trees;
}
function boosted(f, rows = [], targetDate = "") {
  const trees = trainBoostedModel(rows, targetDate);
  if (!trees.length) return normalize([1, 1, 1]);
  const vector = forestFeatures(f); const logits = [0, 0, 0];
  for (const round of trees) for (let outcome = 0; outcome < 3; outcome += 1) {
    const tree = round[outcome];
    logits[outcome] += 0.15 * (vector[tree.feature] <= tree.threshold ? tree.leftMean : tree.rightMean);
  }
  const probabilities = softmaxLogits(logits);
  return normalize(probabilities);
}
const leafwiseModelCache = new WeakMap();
function trainLeafwiseTree(samples, targets, maxLeaves = 4) {
  const root = { samples };
  const leaves = [root];
  while (leaves.length < maxLeaves) {
    let best = null;
    for (const leaf of leaves) {
      if (leaf.samples.length < 4) continue;
      const split = regressionStump(leaf.samples, leaf.samples.map((sample, index) => targets[samples.indexOf(sample)]), 0);
      if (!split || split.error >= (best?.error ?? Infinity)) continue;
      const leftSamples = leaf.samples.filter((sample) => sample.x[split.feature] <= split.threshold);
      const rightSamples = leaf.samples.filter((sample) => sample.x[split.feature] > split.threshold);
      if (leftSamples.length < 2 || rightSamples.length < 2) continue;
      best = { leaf, split, leftSamples, rightSamples };
    }
    if (!best) break;
    best.leaf.feature = best.split.feature; best.leaf.threshold = best.split.threshold;
    best.leaf.left = { samples: best.leftSamples, value: best.split.leftMean };
    best.leaf.right = { samples: best.rightSamples, value: best.split.rightMean };
    leaves.splice(leaves.indexOf(best.leaf), 1, best.leaf.left, best.leaf.right);
  }
  const setValues = (node) => {
    if (node.value !== undefined) return node;
    node.value = node.samples.reduce((sum, sample) => sum + targets[samples.indexOf(sample)], 0) / node.samples.length;
    if (node.left) { setValues(node.left); setValues(node.right); }
  };
  setValues(root);
  return root;
}
function leafwisePrediction(tree, vector) {
  if (!tree.left) return tree.value;
  return leafwisePrediction(vector[tree.feature] <= tree.threshold ? tree.left : tree.right, vector);
}
function trainLeafwiseModel(rows, targetDate) {
  const cutoff = targetDate || "9999-12-31";
  let byCutoff = leafwiseModelCache.get(rows);
  if (!byCutoff) { byCutoff = new Map(); leafwiseModelCache.set(rows, byCutoff); }
  if (byCutoff.has(cutoff)) return byCutoff.get(cutoff);
  const samples = forestTrainingRows(rows, cutoff).slice(-24);
  if (!samples.length) { byCutoff.set(cutoff, []); return []; }
  const logits = samples.map(() => [0, 0, 0]); const trees = [];
  for (let round = 0; round < 4; round += 1) {
    const probabilities = logits.map(softmaxLogits); const roundTrees = [];
    for (let outcome = 0; outcome < 3; outcome += 1) {
      const residuals = samples.map((sample, index) => (sample.y === outcome ? 1 : 0) - probabilities[index][outcome]);
      const tree = trainLeafwiseTree(samples, residuals);
      roundTrees.push(tree);
      for (let index = 0; index < samples.length; index += 1) logits[index][outcome] += 0.15 * leafwisePrediction(tree, samples[index].x);
    }
    trees.push(roundTrees);
  }
  byCutoff.set(cutoff, trees);
  return trees;
}
function orderedTeamVector(counts, homeTeam, awayTeam) {
  const get = (team) => {
    const values = counts.get(team) || [1, 1, 1]; const total = values.reduce((sum, value) => sum + value, 0);
    return values.map((value) => value / total);
  };
  const home = get(homeTeam); const away = get(awayTeam);
  return [...home, away[2], away[1], away[0], 1];
}
function orderedVector(counts, homeTeam, awayTeam) { return orderedTeamVector(counts, homeTeam, awayTeam); }
const orderedModelCache = new WeakMap();
function trainOrderedModel(rows, targetDate) {
  const cutoff = targetDate || "9999-12-31";
  let byCutoff = orderedModelCache.get(rows);
  if (!byCutoff) { byCutoff = new Map(); orderedModelCache.set(rows, byCutoff); }
  if (byCutoff.has(cutoff)) return byCutoff.get(cutoff);
  const history = rows.filter((row) => String(row.match_date).slice(0, 10) < cutoff).sort((a, b) => String(a.match_date).localeCompare(String(b.match_date)));
  if (!history.length) { byCutoff.set(cutoff, null); return null; }
  const counts = new Map(); const samples = []; const start = Math.max(0, history.length - 24);
  const get = (team) => counts.get(team) || [1, 1, 1];
  for (let index = 0; index < history.length; index += 1) {
    const row = history[index];
    const vector = orderedTeamVector(counts, row.home_team, row.away_team);
    if (index >= start) samples.push({ x: vector, y: outcomeIndex(row) });
    const homeValues = get(row.home_team); const awayValues = get(row.away_team); const result = outcomeIndex(row);
    homeValues[result] += 1; awayValues[2 - result] += 1;
    counts.set(row.home_team, homeValues); counts.set(row.away_team, awayValues);
  }
  const weights = Array.from({ length: 3 }, () => Array(7).fill(0));
  for (let epoch = 0; epoch < 30; epoch += 1) for (const sample of samples) {
    const probabilities = softmaxLogits(weights.map((row) => row.reduce((sum, value, index) => sum + value * sample.x[index], 0)));
    for (let result = 0; result < 3; result += 1) {
      const residual = (sample.y === result ? 1 : 0) - probabilities[result];
      for (let feature = 0; feature < 7; feature += 1) weights[result][feature] += 0.04 * residual * sample.x[feature];
    }
  }
  const model = { weights, counts }; byCutoff.set(cutoff, model); return model;
}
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
      const probabilities = baseImplementations[modelIndex](validationFeatures, prior, String(validation.match_date).slice(0, 10));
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
  const candidates = baseImplementations.map((implementation) => implementation(f, rows, targetDate));
  const weights = oosWeights(rows, targetDate);
  return normalize(["home", "draw", "away"].map((outcome) => candidates.reduce((sum, probabilities, index) => sum + probabilities[outcome] * weights[index], 0)));
}

export function predictNeoBet(model, rows, homeTeam, awayTeam, targetDate) {
  const f = features(rows, homeTeam, awayTeam, targetDate);
  const implementations = [boosted, leafwise, ordered, forest, bayesian, convolution, recurrent, attention, bivariate, ensemble];
  const index = NEOBET_MODELS.findIndex((entry) => entry.id === model.id);
  const probabilities = index <= 7 || index === 9 ? implementations[index](f, rows, targetDate) : implementations[index](f, rows);
  return { model, probabilities, sample_size: f.sample, data_cutoff: targetDate, scoreline: index === 8 ? bivariateDistribution(f).scoreline : null, status: "draft", decision: "no_bet", calibrated: false, data_requirements_met: f.sample > 0 };
}
