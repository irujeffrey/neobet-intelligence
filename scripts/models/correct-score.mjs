const DAY_MS = 86400000;
const EPSILON = 1e-12;

function validMatch(row) {
  const date = String(row.match_date || "").slice(0, 10);
  const homeGoals = Number(row.home_goals);
  const awayGoals = Number(row.away_goals);
  return /^\d{4}-\d{2}-\d{2}$/.test(date)
    && row.home_team && row.away_team && row.home_team !== row.away_team
    && Number.isInteger(homeGoals) && homeGoals >= 0
    && Number.isInteger(awayGoals) && awayGoals >= 0;
}

export function poissonPmf(goals, lambda) {
  if (!Number.isInteger(goals) || goals < 0 || !Number.isFinite(lambda) || lambda < 0) return 0;
  let factorial = 1;
  for (let i = 2; i <= goals; i += 1) factorial *= i;
  return Math.exp(-lambda) * (lambda ** goals) / factorial;
}

export function dixonColesTau(homeGoals, awayGoals, lambdaHome, lambdaAway, rho) {
  if (homeGoals === 0 && awayGoals === 0) return 1 - lambdaHome * lambdaAway * rho;
  if (homeGoals === 0 && awayGoals === 1) return 1 + lambdaHome * rho;
  if (homeGoals === 1 && awayGoals === 0) return 1 + lambdaAway * rho;
  if (homeGoals === 1 && awayGoals === 1) return 1 - rho;
  return 1;
}

function weightedTeamRates(rows, cutoff, halfLifeDays, priorMatches) {
  const cutoffTime = Date.parse(`${cutoff}T00:00:00.000Z`);
  const teams = new Map();
  let homeGoals = 0; let awayGoals = 0; let totalWeight = 0;
  const ensure = (name) => {
    if (!teams.has(name)) teams.set(name, { homeFor: 0, homeAgainst: 0, homeWeight: 0, awayFor: 0, awayAgainst: 0, awayWeight: 0 });
    return teams.get(name);
  };
  const history = rows.filter(validMatch).filter((row) => String(row.match_date).slice(0, 10) < cutoff)
    .sort((a, b) => String(a.match_date).localeCompare(String(b.match_date)));
  for (const row of history) {
    const age = Math.max(0, (cutoffTime - Date.parse(`${row.match_date.slice(0, 10)}T00:00:00.000Z`)) / DAY_MS);
    const weight = Math.pow(0.5, age / halfLifeDays);
    const hg = Number(row.home_goals); const ag = Number(row.away_goals);
    homeGoals += hg * weight; awayGoals += ag * weight; totalWeight += weight;
    const home = ensure(row.home_team); const away = ensure(row.away_team);
    home.homeFor += hg * weight; home.homeAgainst += ag * weight; home.homeWeight += weight;
    away.awayFor += ag * weight; away.awayAgainst += hg * weight; away.awayWeight += weight;
  }
  const leagueHome = totalWeight ? homeGoals / totalWeight : 1.35;
  const leagueAway = totalWeight ? awayGoals / totalWeight : 1.10;
  const shrink = (observed, weight, prior) => (observed + prior * priorMatches) / (weight + priorMatches);
  const rates = new Map();
  for (const [name, row] of teams) {
    rates.set(name, {
      homeAttack: shrink(row.homeFor, row.homeWeight, leagueHome) / leagueHome,
      homeDefence: shrink(row.homeAgainst, row.homeWeight, leagueAway) / leagueAway,
      awayAttack: shrink(row.awayFor, row.awayWeight, leagueAway) / leagueAway,
      awayDefence: shrink(row.awayAgainst, row.awayWeight, leagueHome) / leagueHome,
      matches: row.homeWeight + row.awayWeight,
    });
  }
  return { history, rates, leagueHome, leagueAway, effectiveMatches: totalWeight };
}

function estimateRho(history, rates, leagueHome, leagueAway) {
  if (history.length < 40) return -0.04;
  const candidates = Array.from({ length: 31 }, (_, index) => -0.15 + index * 0.01);
  let best = { rho: -0.04, loss: Infinity };
  for (const rho of candidates) {
    let loss = 0;
    for (const row of history) {
      const home = rates.get(row.home_team) || {};
      const away = rates.get(row.away_team) || {};
      const lambdaHome = Math.max(0.05, leagueHome * (home.homeAttack || 1) * (away.awayDefence || 1));
      const lambdaAway = Math.max(0.05, leagueAway * (away.awayAttack || 1) * (home.homeDefence || 1));
      const hg = Number(row.home_goals); const ag = Number(row.away_goals);
      const tau = dixonColesTau(hg, ag, lambdaHome, lambdaAway, rho);
      if (tau <= 0) { loss = Infinity; break; }
      const probability = poissonPmf(hg, lambdaHome) * poissonPmf(ag, lambdaAway) * tau;
      loss -= Math.log(Math.max(EPSILON, probability));
    }
    if (loss < best.loss) best = { rho, loss };
  }
  return best.rho;
}

export function fitCorrectScoreModel(rows, targetDate, options = {}) {
  const halfLifeDays = Math.max(30, Number(options.halfLifeDays || 180));
  const priorMatches = Math.max(1, Number(options.priorMatches || 5));
  const fitted = weightedTeamRates(rows, targetDate, halfLifeDays, priorMatches);
  const rho = estimateRho(fitted.history, fitted.rates, fitted.leagueHome, fitted.leagueAway);
  return { ...fitted, rho, halfLifeDays, priorMatches, targetDate, trainingRows: fitted.history.length };
}

export function predictCorrectScore(model, homeTeam, awayTeam, options = {}) {
  if (!model || !homeTeam || !awayTeam || homeTeam === awayTeam) {
    return { status: "NO_BET", reason: "Valid model and two distinct teams are required.", scorelines: [] };
  }
  if (model.trainingRows < 30) {
    return { status: "NO_BET", reason: "Fewer than 30 prior matches are available for this competition.",
      trainingRows: model.trainingRows, scorelines: [], distribution: [] };
  }
  const home = model.rates.get(homeTeam) || {};
  const away = model.rates.get(awayTeam) || {};
  const lambdaHome = Math.max(0.05, Math.min(4.5, model.leagueHome * (home.homeAttack || 1) * (away.awayDefence || 1)));
  const lambdaAway = Math.max(0.05, Math.min(4.5, model.leagueAway * (away.awayAttack || 1) * (home.homeDefence || 1)));
  const maxGoals = Math.max(5, Math.min(12, Number(options.maxGoals || 8)));
  const raw = [];
  for (let h = 0; h <= maxGoals; h += 1) {
    for (let a = 0; a <= maxGoals; a += 1) {
      const tau = dixonColesTau(h, a, lambdaHome, lambdaAway, model.rho);
      const probability = poissonPmf(h, lambdaHome) * poissonPmf(a, lambdaAway) * tau;
      raw.push({ home: h, away: a, probability: Math.max(0, probability) });
    }
  }
  const mass = raw.reduce((sum, item) => sum + item.probability, 0);
  if (!Number.isFinite(mass) || mass <= 0) return { status: "NO_BET", reason: "Score probability mass is invalid.", scorelines: [] };
  const distribution = raw.map((item) => ({ ...item, probability: item.probability / mass }));
  const scorelines = [...distribution].sort((a, b) => b.probability - a.probability).slice(0, 5);
  return {
    status: "EXPERIMENTAL_NO_BET",
    reason: "Uncalibrated research forecast; not an approved bet.",
    expectedGoals: { home: lambdaHome, away: lambdaAway },
    rho: model.rho,
    trainingRows: model.trainingRows,
    distribution,
    scorelines,
  };
}

export function evaluateCorrectScore(rows, options = {}) {
  const ordered = rows.filter(validMatch).sort((a, b) => a.match_date.localeCompare(b.match_date));
  const minimumTraining = Math.max(30, Number(options.minimumTraining || 60));
  const trainStart = Math.max(minimumTraining, Math.floor(ordered.length * (options.trainFraction || 0.7)));
  const training = ordered.slice(0, trainStart);
  const test = ordered.slice(trainStart);
  if (!training.length || !test.length) {
    return { evaluated: 0, exactTop1Rate: null, top3Coverage: null, top5Coverage: null,
      meanExactScoreLogLoss: null, reason: "Insufficient chronological training or holdout rows.",
      evaluationMethod: "fixed chronological holdout; all test forecasts use only the earlier training period" };
  }
  const model = fitCorrectScoreModel(training, test[0].match_date, options);
  let evaluated = 0; let exactTop1 = 0; let top3 = 0; let top5 = 0; let logLoss = 0;
  for (const actual of test) {
    const forecast = predictCorrectScore(model, actual.home_team, actual.away_team, options);
    if (!forecast.distribution?.length || forecast.trainingRows < minimumTraining) continue;
    const actualKey = `${Number(actual.home_goals)}-${Number(actual.away_goals)}`;
    const ranked = forecast.scorelines.map((item) => `${item.home}-${item.away}`);
    const actualProbability = forecast.distribution.find((item) => `${item.home}-${item.away}` === actualKey)?.probability || EPSILON;
    evaluated += 1;
    if (ranked[0] === actualKey) exactTop1 += 1;
    if (ranked.slice(0, 3).includes(actualKey)) top3 += 1;
    if (ranked.slice(0, 5).includes(actualKey)) top5 += 1;
    logLoss -= Math.log(Math.max(EPSILON, actualProbability));
  }
  return {
    evaluated,
    trainingRows: training.length,
    testRows: test.length,
    exactTop1Rate: evaluated ? exactTop1 / evaluated : null,
    top3Coverage: evaluated ? top3 / evaluated : null,
    top5Coverage: evaluated ? top5 / evaluated : null,
    meanExactScoreLogLoss: evaluated ? logLoss / evaluated : null,
    evaluationMethod: "fixed chronological holdout; all test forecasts use only the earlier training period",
  };
}
