import { features, normalize, poisson1x2, eloRatings, outcome } from "../football-features.mjs";
import { KAIRO_MODELS } from "./registry.mjs";

const soft = (home, draw, away) => normalize([Math.exp(home), Math.exp(draw), Math.exp(away)]);
function bayesian(f) { const h = (f.home.wins + 1) / (f.home.matches + 3); const a = (f.away.wins + 1) / (f.away.matches + 3); return soft(1.4 * (h - a) + 0.2, 1.1 * f.drawRate, 1.4 * (a - h)); }
function markov(rows, f) { const prior = rows.filter((r) => r.home_team === f.homeTeam || r.away_team === f.homeTeam).slice(-12); const transitions = { home: 1, draw: 1, away: 1 }; prior.forEach((r) => { transitions[outcome(Number(r.home_goals), Number(r.away_goals))] += 1; }); const total = Object.values(transitions).reduce((a, b) => a + b, 0); return { home: transitions.home / total, draw: transitions.draw / total, away: transitions.away / total }; }
function gp(f) { const distance = Math.abs(f.goalDiff) + Math.abs(f.formDiff) * 2; const similarity = Math.exp(-distance * distance / 2); return soft(similarity + 0.15, f.drawRate + (1 - similarity) * 0.2, 1 - similarity + 0.15); }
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
function hmm(rows, f) { const recent = rows.slice(-20); const high = recent.filter((r) => Number(r.home_goals) + Number(r.away_goals) >= 3).length / Math.max(1, recent.length); const regime = high > 0.5 ? 1.2 : 0.8; return poisson1x2(Math.max(0.2, f.homeGoals * regime + f.goalDiff * 0.1), Math.max(0.2, f.awayGoals * regime - f.goalDiff * 0.1)).probabilities; }
function graph(rows, f) { const ratings = eloRatings(rows); const h = ratings.get(f.homeTeam) ?? 1500; const a = ratings.get(f.awayTeam) ?? 1500; const edge = (h - a) / 400; return soft(edge + 0.35, f.drawRate, -edge); }
function temporal(f) { const gate = 1 / (1 + Math.exp(-3 * f.sample / (f.sample + 50))); const fused = gate * f.formDiff + (1 - gate) * f.goalDiff / 3; return soft(fused + 0.25, f.drawRate, -fused); }
function survival(f) { const homeHazard = Math.max(0.1, f.home.scored + 0.25) / Math.max(0.2, f.away.conceded); const awayHazard = Math.max(0.1, f.away.scored) / Math.max(0.2, f.home.conceded + 0.25); return normalize([homeHazard, 1 / (1 + homeHazard + awayHazard), awayHazard]); }
function regime(f) { const volatility = Math.min(1, Math.abs(f.attackDiff) / 2 + Math.abs(f.goalDiff) / 3); const low = poisson1x2(1.05, 0.95).probabilities; const high = poisson1x2(1.8 + f.goalDiff * 0.1, 1.4 - f.goalDiff * 0.1).probabilities; return normalize([low.home * (1 - volatility) + high.home * volatility, low.draw * (1 - volatility) + high.draw * volatility, low.away * (1 - volatility) + high.away * volatility]); }

export function predictKairo(model, rows, homeTeam, awayTeam, targetDate) {
  const f = features(rows, homeTeam, awayTeam, targetDate);
  const implementations = [bayesian, markov, gp, negbin, skellam, hmm, graph, temporal, survival, regime];
  const index = KAIRO_MODELS.findIndex((entry) => entry.id === model.id);
  const probabilities = index === 1 || index === 5 || index === 6 ? implementations[index](rows, f) : implementations[index](f);
  return { model, probabilities: probabilities.probabilities ?? probabilities, sample_size: f.sample, data_cutoff: targetDate, scoreline: index === 3 ? probabilities.scoreline : index === 4 ? skellamDistribution(f).scoreline : null, status: "draft", decision: "no_bet", calibrated: false, data_requirements_met: f.sample > 0 };
}
