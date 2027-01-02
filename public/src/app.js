/*
 * NeoBet Intelligence — shared certainty rules and page interactions.
 * Prediction records must come from a verified, licensed provider and a calibrated model.
 */
(function () {
  "use strict";

  const certaintyBands = [
    { key: "very-high", label: "Very High", min: 0.8, max: 1, color: "#176b48" },
    { key: "high", label: "High", min: 0.7, max: 0.8, color: "#35a66f" },
    { key: "moderate", label: "Moderate", min: 0.6, max: 0.7, color: "#f1ca54" },
    { key: "low", label: "Low", min: 0.5, max: 0.6, color: "#ef9147" },
    { key: "very-low", label: "Very Low", min: 0, max: 0.5, color: "#e26362" },
  ];
  const TIME_ZONE = "Africa/Lagos";

  /**
   * Returns display certainty only for calibrated predictions that pass quality gates.
   * Probability and confidence stay separate; neither is a guarantee.
   */
  function getCertainty(prediction) {
    if (!prediction || !Number.isFinite(prediction.probability)) {
      return noBet(prediction?.noBetReason || "Missing probability");
    }
    const p = prediction.probability;
    if (p < 0 || p > 1) return noBet("Invalid probability");
    if (prediction.calibrated !== true) return noBet("Model is not calibrated");
    if (prediction.dataQuality !== "good") return noBet("Data quality is insufficient");
    if (prediction.oddsRequired && prediction.oddsFresh !== true) return noBet("Odds are unavailable or stale");
    if (!Number.isFinite(prediction.uncertainty) || prediction.uncertainty > 0.2) return noBet("Model uncertainty is excessive");
    const band = certaintyBands.find((item) => p >= item.min && p < item.max) || certaintyBands[0];
    return { key: band.key, label: band.label, color: band.color, probability: p, percentage: `${(p * 100).toFixed(1)}%`, noBet: false };
  }

  function noBet(reason) {
    return { key: "no-bet", label: "NO BET", color: "#8993a1", probability: null, percentage: null, reason, noBet: true };
  }

  window.NeoBet = Object.freeze({ certaintyBands, getCertainty });

  const legend = document.getElementById("certainty-legend");
  if (legend) {
    legend.innerHTML = certaintyBands.map((band) => {
      const upper = band.max === 1 ? "100%" : `${Math.round(band.max * 100) - 1}%`;
      return `<div class="certainty-item"><span class="certainty-swatch" style="--certainty-color:${band.color}"></span><div><strong>${band.label}</strong><small>${Math.round(band.min * 100)}%–${upper}</small></div></div>`;
    }).join("") + '<div class="certainty-item"><span class="certainty-swatch no-bet-swatch"></span><div><strong>NO BET</strong><small>Insufficient data</small></div></div>';
  }

  const pageNames = { home: "Overview", football: "Football centre", kairo: "KAIRO forecasts", basketball: "Basketball centre", picks: "Best picks", "picks-of-the-day": "Picks of the Day", performance: "Performance", "model-lab": "Model Lab", godmode: "GODMODE forecasts", audit: "Prediction audit", "match-analysis": "Match analysis", methodology: "Methodology", responsible: "Responsible use", privacy: "Privacy", terms: "Terms", admin: "System status" };
  function refreshOverviewClock() {
    const now = new Date();
    const dateText = new Intl.DateTimeFormat("en-NG", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: TIME_ZONE }).format(now).toUpperCase();
    const clockText = new Intl.DateTimeFormat("en-NG", { hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: TIME_ZONE, timeZoneName: "short" }).format(now);
    const hour = Number(new Intl.DateTimeFormat("en-NG", { hour: "numeric", hourCycle: "h23", timeZone: TIME_ZONE }).format(now));
    const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
    document.querySelectorAll("[data-overview-date]").forEach((element) => { element.textContent = dateText; });
    document.querySelectorAll("[data-overview-clock]").forEach((element) => { element.textContent = clockText; });
    document.querySelectorAll("[data-overview-greeting]").forEach((element) => { element.textContent = greeting; });
  }
  refreshOverviewClock();
  window.setInterval(refreshOverviewClock, 1000);
  const homeMarkup = document.getElementById("page-content").innerHTML;
  let selectedFixture = null;
  const emptyNotice = (label, title, body) => `<div class="page-empty"><div class="page-empty-mark">✳</div><div><div class="empty-label"><span></span> ${label}</div><h3>${title}</h3><p>${body}</p></div></div>`;
  const pageMarkup = {
    football: `<div class="page-intro"><div><div class="eyebrow"><span class="eyebrow-line"></span> SPORT CENTRE</div><h1>Football<span class="title-period">.</span></h1><p class="subhead">Upcoming fixtures from Football-Data.org, shown in your local time.</p></div><span class="page-status">● FOOTBALL-DATA.ORG FEED</span></div><section class="page-panel fixtures-panel"><div class="fixture-toolbar"><div><div class="eyebrow small-eyebrow">MATCH SCHEDULE</div><h2>Upcoming fixtures</h2></div><button class="button button-quiet" type="button" data-refresh-football>↻ Refresh</button></div><div class="sports-fixture-list" id="football-fixture-list" aria-live="polite"><p class="fixture-message">Loading upcoming football fixtures…</p></div></section><section class="page-panel shadow-disclosure"><strong>Today’s football forecasts</strong><p>Open the daily board for model forecasts across today’s competitions. These are not approved bets: every selection remains NO BET, and estimates are hidden when data or model checks fail.</p><button class="button button-quiet" type="button" data-goto="model-lab">View today’s forecasts →</button></section><section class="page-panel"><div class="panel-heading"><div><div class="eyebrow small-eyebrow">CERTAINTY GUIDE</div><h2>Same calibrated scale for every market</h2></div></div><div class="certainty-legend page-legend"></div><p class="panel-footnote">A grey NO BET status applies whenever data quality, model calibration, odds freshness, or uncertainty checks fail.</p></section>`,
    kairo: `<div class="page-intro"><div><div class="eyebrow"><span class="eyebrow-line"></span> INDEPENDENT MODEL</div><h1>KAIRO<span class="title-period">.</span></h1><p class="subhead">Independent football forecasts, published openly with a transparent record.</p></div><div class="shadow-page-actions"><span class="page-status">PUBLIC EXPERIMENTAL MODEL</span><button class="button button-quiet" type="button" data-refresh-kairo>↻ Refresh forecasts</button></div></div><section class="page-panel shadow-disclosure"><div class="shadow-league-heading"><strong>KAIRO Hybrid · Football 1X2</strong><span class="fixture-no-bet shadow-no-bet">EXPERIMENTAL · NO BET</span></div><p>KAIRO is available to all visitors. Its probabilities are experimental estimates from an independent Dixon–Coles Poisson and Elo blend. The model has not completed calibration or enough prospective paired testing to establish predictive performance. Every displayed forecast is for information and research only, not a betting recommendation.</p><p class="panel-footnote">Fixtures are shown with source quality and update context. A forecast is withheld when the probability set is incomplete, the fixture data is not rated good, or the source is stale.</p></section><div id="kairo-board-content" aria-live="polite"><p class="fixture-message">Loading public KAIRO forecasts…</p></div>` ,
    basketball: `<div class="page-intro"><div><div class="eyebrow"><span class="eyebrow-line"></span> SPORT CENTRE</div><h1>Basketball<span class="title-period">.</span></h1><p class="subhead">NBA and WNBA analysis, subject to provider public-display permissions, with a separate experimental NBA model board.</p></div><span class="page-status">● PUBLIC FEED · LICENSE GATED</span></div><section class="page-panel fixtures-panel"><div class="fixture-toolbar"><div><div class="eyebrow small-eyebrow">MATCH SCHEDULE</div><h2>Upcoming fixtures</h2></div><button class="button button-quiet" type="button" data-refresh-basketball>↻ Refresh</button></div><div class="sports-fixture-list" id="basketball-fixture-list" aria-live="polite"><p class="fixture-message">Loading upcoming basketball fixtures…</p></div></section><section class="page-panel shadow-disclosure"><div class="shadow-league-heading"><strong>Today’s experimental NBA picks</strong><span class="fixture-no-bet shadow-no-bet">NO BET · EXPERIMENTAL</span></div><p>Eligible games show the leading score-history estimate and exact probability. The model is uncalibrated, betting value is not assessed, and every game remains grey NO BET. Estimates are hidden if source licensing, fixture quality, freshness, or timing checks fail.</p><button class="button button-quiet" type="button" data-refresh-basketball-experiment>↻ Refresh NBA experiment</button><div id="basketball-shadow-content" aria-live="polite"><p class="fixture-message">Loading today’s NBA experimental estimates…</p></div></section><section class="page-panel"><div class="panel-heading"><div><div class="eyebrow small-eyebrow">CERTAINTY GUIDE</div><h2>Same calibrated scale for every market</h2></div></div><div class="certainty-legend page-legend"></div><p class="panel-footnote">Experimental NBA probabilities do not receive certainty colours until calibration and publication checks pass. A grey NO BET status applies when those checks fail.</p></section>`,
    picks: `<div class="page-intro"><div><div class="eyebrow"><span class="eyebrow-line"></span> DAILY FOOTBALL BOARD</div><h1>Best picks<span class="title-period">.</span></h1><p class="subhead">Today’s football forecasts appear below as unverified model outputs and remain NO BET.</p></div><div class="shadow-page-actions"><span class="page-status shadow-status">FORECASTS · UNVERIFIED · NO BET</span><button class="button button-quiet" type="button" data-refresh-shadow>↻ Refresh today</button></div></div>${emptyNotice("UNVERIFIED FORECASTS", "Current model forecasts are shown below.", "These are live model forecasts, not verified betting recommendations. Current-season forward testing is incomplete, so every selection remains NO BET. Odds and betting value are not assessed.")}<section class="page-panel shadow-disclosure"><strong>Daily football model forecasts · unverified</strong><p>Today’s leading 1X2 estimates across eligible football competitions appear below. Every card keeps its unverified and NO BET labels. NBA estimates remain hidden until the provider’s public-display terms allow sharing.</p><div class="experimental-board-link"><span>NBA EXPERIMENTAL BOARD</span><button class="button button-quiet" type="button" data-goto="basketball">Open Basketball page →</button></div></section><div id="shadow-lab-content" aria-live="polite"><p class="fixture-message">Loading today’s football forecasts…</p></div><section class="page-panel"><div class="eyebrow small-eyebrow">APPROVAL GATES</div><div class="principle-grid"><div><b>01</b><strong>Calibration</strong><small>Chronological held-out performance must support published probabilities.</small></div><div><b>02</b><strong>Data reliability</strong><small>Fixture data must be good quality and updated within seven days.</small></div><div><b>03</b><strong>Betting value</strong><small>Value remains separate; model forecasts do not assess odds.</small></div></div></section>`,
    "picks-of-the-day": `<div class="page-intro"><div><div class="eyebrow"><span class="eyebrow-line"></span> IMMUTABLE DAILY RECORD</div><h1>Picks of the Day<span class="title-period">.</span></h1><p class="subhead">One recorded selection per Nigeria calendar day, with previous results retained.</p></div><span class="page-status shadow-status">EXPERIMENTAL · NO BET</span></div><section class="page-panel shadow-disclosure"><strong>How the daily pick works</strong><p>One strongest qualifying football 1X2 estimate is snapshotted for the day. If no selection passes the quality thresholds, the record is NO PICK. The selection is never replaced after publication. Final scores determine WON or LOST; pending or unverified results remain pending.</p><p class="panel-footnote">Current model forecasts are experimental and uncalibrated. This page does not publish approved betting recommendations. Basketball estimates remain excluded while public-display permission is disabled.</p></section><div id="pod-page-content" aria-live="polite"><p class="fixture-message">Loading daily pick archive…</p></div>`,
    performance: `<div class="page-intro"><div><div class="eyebrow"><span class="eyebrow-line"></span> TRACK RECORD</div><h1>Performance<span class="title-period">.</span></h1><p class="subhead">A transparent record of published predictions and settled outcomes.</p></div></div><section class="stats-grid page-stats"><article class="stat-card"><div class="stat-heading">SETTLED PREDICTIONS</div><div class="stat-value">—</div><div class="stat-foot muted">No settled records</div></article><article class="stat-card"><div class="stat-heading">ACCURACY</div><div class="stat-value">—<small>%</small></div><div class="stat-foot muted">Not yet available</div></article><article class="stat-card"><div class="stat-heading">BRIER SCORE</div><div class="stat-value">—</div><div class="stat-foot muted">Requires settled outcomes</div></article><article class="stat-card"><div class="stat-heading">LOG LOSS</div><div class="stat-value">—</div><div class="stat-foot muted">Requires settled outcomes</div></article></section>${emptyNotice("NO SETTLED RESULTS", "The record begins when predictions are published.", "Performance will be calculated from the permanent prediction audit. No historical results or ROI are fabricated.")}`,
    "model-lab": `<div class="page-intro"><div><div class="eyebrow"><span class="eyebrow-line"></span> DAILY FOOTBALL BOARD</div><h1>Football forecasts<span class="title-period">.</span></h1><p class="subhead">Today’s model forecasts across eligible competitions in the football feed.</p></div><div class="shadow-page-actions"><span class="page-status shadow-status">FORECASTS · UNVERIFIED · NO BET</span><button class="button button-quiet" type="button" data-refresh-shadow>↻ Refresh today</button></div></div><section class="page-panel shadow-disclosure"><strong>Model estimates · unverified and not betting recommendations</strong><p>Only matches scheduled for today are listed. For eligible matches, the leading model outcome and exact probability are shown as the model forecast. Every match remains a grey NO BET because the models are unverified and betting value is not assessed. Estimates are hidden when fixture data quality is not good, source data is missing or older than seven days, or a league model is unavailable. Probabilities are not guarantees.</p></section><div id="shadow-lab-content" aria-live="polite"><p class="fixture-message">Loading today’s football forecasts…</p></div>`,
    godmode: `<div class="page-intro"><div><div class="eyebrow"><span class="eyebrow-line"></span> INDEPENDENT RESEARCH ENGINE</div><h1>GODMODE<span class="title-period">.</span></h1><p class="subhead">Independent football research forecasts, shown transparently from the persisted research ledger.</p></div><div class="shadow-page-actions"><span class="page-status shadow-status">RESEARCH · NO BET</span><button class="button button-quiet" type="button" data-refresh-godmode>↻ Refresh forecasts</button></div></div><section class="page-panel shadow-disclosure"><strong>GODMODE research forecasts</strong><p>These are independent model estimates for research and evaluation. They are not calibrated public picks, betting recommendations, or approvals. Every row remains NO BET, draft, and uncalibrated.</p></section><div id="godmode-forecast-content" aria-live="polite"><p class="fixture-message">Loading GODMODE forecasts…</p></div>`,
    audit: `<div class="page-intro"><div><div class="eyebrow"><span class="eyebrow-line"></span> PERMANENT RECORD</div><h1>Prediction audit<span class="title-period">.</span></h1><p class="subhead">Original timestamps, model versions, and settlement outcomes.</p></div></div>${emptyNotice("AUDIT VIEW PENDING", "Every published prediction will leave a trace.", "The database schema is ready. The audit interface will be connected when calibrated predictions and settlements are implemented.")}<section class="page-panel"><div class="eyebrow small-eyebrow">RECORDED FOR EACH PICK</div><div class="principle-grid"><div><b>01</b><strong>Original prediction</strong><small>Sport, market, probability, model version, and published time.</small></div><div><b>02</b><strong>Settlement</strong><small>Win, loss, push, or void against the verified result.</small></div><div><b>03</b><strong>Evaluation</strong><small>Accuracy and probability scoring by sport and market.</small></div></div></section>`,
    "match-analysis": `<div class="page-intro"><div><div class="eyebrow"><span class="eyebrow-line"></span> MATCH REPORT</div><h1>Match analysis<span class="title-period">.</span></h1><p class="subhead">Verified fixture details and model status.</p></div></div><div id="selected-match-analysis"></div><section class="page-panel"><div class="eyebrow small-eyebrow">PREDICTION DISPLAY</div><div class="principle-grid"><div><b>01</b><strong>Probability</strong><small>Shown only when a calibrated prediction is available.</small></div><div><b>02</b><strong>Model confidence</strong><small>Reported separately from probability.</small></div><div><b>03</b><strong>Data quality &amp; value</strong><small>Source freshness and odds context, shown independently.</small></div></div></section>`,
    methodology: `<div class="page-intro"><div><div class="eyebrow"><span class="eyebrow-line"></span> HOW IT WORKS</div><h1>Methodology<span class="title-period">.</span></h1><p class="subhead">Numerical predictions come from statistical models. Explanations must follow verified inputs.</p></div></div><section class="page-panel methodology-panel"><div class="eyebrow small-eyebrow">THE PRINCIPLES</div><div class="method-row"><span>01</span><div><strong>Calibrated probabilities</strong><p>Certainty labels come from calibrated model probabilities, not subjective opinions. Football and basketball share the same thresholds.</p></div></div><div class="method-row"><span>02</span><div><strong>Independent measurements</strong><p>Probability, model confidence, data quality, and betting value answer different questions and remain separate in the interface.</p></div></div><div class="method-row"><span>03</span><div><strong>Data quality gates</strong><p>Uncalibrated output, poor source quality, stale required odds, or excessive model uncertainty results in a grey NO BET.</p></div></div><div class="method-row"><span>04</span><div><strong>Permanent audit</strong><p>Published predictions retain their original timestamp and model version, then settle against verified results.</p></div></div></section><section class="page-panel"><div class="eyebrow small-eyebrow">CERTAINTY SCALE</div><div class="certainty-legend page-legend"></div><p class="panel-footnote">These probability ranges describe model estimates. They do not imply that an outcome is guaranteed.</p></section><section class="page-panel"><div class="eyebrow small-eyebrow">MODEL VALIDATION</div><h2>Research before release.</h2><p class="panel-copy">Independent challenger models are tested on chronological holdouts before any publication decision. The football and NBA research record documents source licenses, chronological season splits, comparative metrics, and coverage limitations. KAIRO remains experimental and NO BET.</p><a class="view-all" href="https://github.com/irujeffrey/neobet-intelligence/blob/main/MODEL_EVALUATION.md" target="_blank" rel="noopener noreferrer">Read the model evaluation record ↗</a></section>`,
    responsible: `<div class="page-intro"><div><div class="eyebrow"><span class="eyebrow-line"></span> RESPONSIBLE USE</div><h1>Keep perspective<span class="title-period">.</span></h1><p class="subhead">Sports outcomes are uncertain. A probability is an estimate, not a promise.</p></div></div><section class="page-panel responsible-panel"><div class="responsible-symbol">♡</div><h2>For information and entertainment.</h2><p>NeoBet Intelligence is designed to explain model estimates and their limitations. It does not guarantee results or provide financial advice. Never stake money you cannot afford to lose, and take a break if betting stops being enjoyable.</p><p>Predictions can be wrong even when data is complete and the model is calibrated. NO BET means the available information does not meet our current reliability checks.</p></section>`,
    privacy: `<div class="page-intro"><div><div class="eyebrow"><span class="eyebrow-line"></span> LEGAL</div><h1>Privacy<span class="title-period">.</span></h1><p class="subhead">A starter privacy notice for the development preview.</p></div></div><section class="page-panel"><h2>Preview status</h2><p class="panel-copy">This site does not include accounts, tracking analytics, or advertising. It requests football and basketball fixture data server-side and stores it in Cloudflare D1. Hosting providers may process standard server logs. This draft must be updated before adding analytics, advertising, or user accounts.</p><p class="panel-footnote">This draft is not legal advice and must be reviewed for the deployed service and its actual providers.</p></section>`,
    terms: `<div class="page-intro"><div><div class="eyebrow"><span class="eyebrow-line"></span> LEGAL</div><h1>Terms of use<span class="title-period">.</span></h1><p class="subhead">Informational sports forecasts and analysis.</p></div></div><section class="page-panel"><h2>Unverified football forecasts and experimental NBA estimates</h2><p class="panel-copy">NeoBet displays unverified football model forecasts and may display experimental NBA estimates for transparency. These outputs are not approved betting picks, remain NO BET, may be inaccurate, and are not guarantees, betting recommendations, or financial advice. Betting value is not assessed. Users are responsible for their own decisions.</p><p class="panel-footnote">Football fixtures are attributed to Football-Data.org. NBA experimental estimates remain hidden unless NeoBet has a provider plan or written permission that allows public display. Do not use unverified forecasts or experimental estimates as a basis for wagering.</p></section>`,
    admin: `<div class="page-intro"><div><div class="eyebrow"><span class="eyebrow-line"></span> PUBLIC SYSTEM STATUS</div><h1>System status<span class="title-period">.</span></h1><p class="subhead">Provider status, data quality, and system operations.</p></div></div>${emptyNotice("OPERATIONS RUN THROUGH GITHUB", "Provider sync is managed in Actions.", "The GitHub Actions workflow fetches licensed provider data and writes it to D1. No public database write endpoint is exposed.")}<section class="page-panel" id="godmode-status-panel"><div class="panel-heading"><div><div class="eyebrow small-eyebrow">GODMODE RESEARCH</div><h2>Independent research pipeline</h2></div></div><p class="fixture-message">Loading GODMODE status…</p></section>`,
  };

  function renderLegend(container) {
    container.innerHTML = certaintyBands.map((band) => {
      const upper = band.max === 1 ? "100%" : `${Math.round(band.max * 100) - 1}%`;
      return `<div class="certainty-item"><span class="certainty-swatch" style="--certainty-color:${band.color}"></span><div><strong>${band.label}</strong><small>${Math.round(band.min * 100)}%–${upper}</small></div></div>`;
    }).join("") + '<div class="certainty-item"><span class="certainty-swatch no-bet-swatch"></span><div><strong>NO BET</strong><small>Insufficient data</small></div></div>';
  }

  function showPage(page) {
    const title = pageNames[page] || "Overview";
    document.getElementById("current-crumb").textContent = title;
    document.querySelectorAll(".nav-link").forEach((link) => link.classList.toggle("active", link.dataset.page === page));
    const content = document.getElementById("page-content");
    content.innerHTML = page === "home" ? homeMarkup : (pageMarkup[page] || pageMarkup["match-analysis"]);
    content.querySelectorAll(".page-legend").forEach(renderLegend);
    if (page === "football") loadSportFixtures(content, "football");
    if (page === "kairo") loadKairoBoard(content);
    if (page === "basketball") { loadSportFixtures(content, "basketball"); loadBasketballExperiment(content); }
    if (page === "model-lab" || page === "picks") loadShadowLab(content);
    if (page === "godmode") loadGodmodeForecasts(content);
    if (page === "picks-of-the-day") loadPicksOfTheDayPage(content);
    if (page === "performance") loadPerformance(content);
    if (page === "audit") loadAudit(content);
    if (page === "admin") loadAdmin(content);
    if (page === "match-analysis") renderMatchAnalysis(content);
    content.querySelectorAll("[data-goto]").forEach((button) => button.addEventListener("click", () => showPage(button.dataset.goto)));
    content.querySelectorAll(".view-all").forEach((link) => link.addEventListener("click", (event) => { event.preventDefault(); showPage(link.getAttribute("href").slice(1)); }));
    document.querySelector(".sidebar").classList.remove("menu-open");
    if (page === "home") { refreshProviderStatus(); loadOverviewLineup(); loadPicksOfTheDayHome(); }
    if (page === "model-lab") loadModelRegistry(content, "NEOBET");
    if (page === "kairo") loadModelRegistry(content, "KAIRO");
    window.location.hash = page === "home" ? "home" : page;
  }

  document.querySelectorAll(".nav-link").forEach((link) => link.addEventListener("click", (event) => { event.preventDefault(); showPage(link.dataset.page); }));
  document.querySelectorAll(".footer-links a").forEach((link) => link.addEventListener("click", (event) => { event.preventDefault(); showPage(link.getAttribute("href").slice(1)); }));
  document.querySelectorAll("[data-goto]").forEach((button) => button.addEventListener("click", () => showPage(button.dataset.goto)));
  document.querySelectorAll(".view-all").forEach((link) => link.addEventListener("click", (event) => { event.preventDefault(); showPage(link.getAttribute("href").slice(1)); }));

  document.querySelectorAll(".sport-tab").forEach((tab) => tab.addEventListener("click", () => {
    document.querySelectorAll(".sport-tab").forEach((other) => { other.classList.remove("selected"); other.setAttribute("aria-selected", "false"); });
    tab.classList.add("selected"); tab.setAttribute("aria-selected", "true");
  }));

  document.getElementById("mobile-menu").addEventListener("click", () => document.querySelector(".sidebar").classList.toggle("menu-open"));
  document.getElementById("refresh-button").addEventListener("click", () => {
    refreshProviderStatus();
    loadOverviewLineup();
    showToast("Run Sync NeoBet sports data from GitHub Actions to refresh fixtures");
  });

  async function refreshDatabaseStatus() {
    const dot = document.getElementById("database-status-dot");
    const message = document.getElementById("database-status-message");
    try {
      const response = await fetch("/api/health", { cache: "no-store" });
      if (!response.headers.get("content-type")?.includes("application/json")) return;
      const result = await response.json();
      if (result.ok && result.schema === "ready") {
        message.textContent = "Connected";
        dot.classList.add("connected");
      } else if (result.database === "schema_pending") {
        message.textContent = "Migration pending";
      } else if (result.database === "not_bound") {
        message.textContent = "Binding pending";
      } else {
        message.textContent = "Unavailable";
      }
    } catch {
      message.textContent = "Not connected";
    }
  }

  async function refreshProviderStatus() {
    const value = document.getElementById("provider-sync-value");
    const foot = document.getElementById("provider-sync-foot");
    if (!value || !foot) return;
    try {
      const response = await fetch("/api/data-status", { cache: "no-store" });
      if (!response.ok) throw new Error("Status unavailable");
      const result = await response.json();
      const providers = result.providers || [];
      if (!providers.length) {
        value.innerHTML = '<span class="quality-mark"></span>Waiting';
        foot.textContent = "Run the sync from GitHub Actions";
        return;
      }
      const failed = providers.filter((provider) => provider.status !== "succeeded");
      const fixtureCount = providers.reduce((total, provider) => total + (provider.records_received || 0), 0);
      value.innerHTML = `<span class="quality-mark"></span>${failed.length ? "Check sync" : "Synced"}`;
      foot.textContent = failed.length ? "Open the GitHub sync run for details" : `${fixtureCount} fixtures in latest provider runs`;
    } catch {
      value.innerHTML = '<span class="quality-mark"></span>Status unavailable';
      foot.textContent = "Check the GitHub sync workflow";
    }
  }

  refreshDatabaseStatus();
  refreshProviderStatus();
  loadOverviewLineup();
  window.addEventListener("hashchange", () => {
    const page = window.location.hash.slice(1) || "home";
    if (pageNames[page]) showPageWithoutHistory(page);
  });

  function showPageWithoutHistory(page) {
    const title = pageNames[page] || "Overview";
    document.getElementById("current-crumb").textContent = title;
    document.querySelectorAll(".nav-link").forEach((link) => link.classList.toggle("active", link.dataset.page === page));
    const content = document.getElementById("page-content");
    content.innerHTML = page === "home" ? homeMarkup : (pageMarkup[page] || pageMarkup["match-analysis"]);
    content.querySelectorAll(".page-legend").forEach(renderLegend);
    if (page === "football") loadSportFixtures(content, "football");
    if (page === "kairo") loadKairoBoard(content);
    if (page === "basketball") { loadSportFixtures(content, "basketball"); loadBasketballExperiment(content); }
    if (page === "model-lab" || page === "picks") loadShadowLab(content);
    if (page === "godmode") loadGodmodeForecasts(content);
    if (page === "performance") loadPerformance(content);
    if (page === "audit") loadAudit(content);
    if (page === "admin") loadAdmin(content);
    if (page === "match-analysis") renderMatchAnalysis(content);
    content.querySelectorAll("[data-goto]").forEach((button) => button.addEventListener("click", () => showPage(button.dataset.goto)));
    content.querySelectorAll(".view-all").forEach((link) => link.addEventListener("click", (event) => { event.preventDefault(); showPage(link.getAttribute("href").slice(1)); }));
    if (page === "home") { refreshProviderStatus(); loadOverviewLineup(); }
    if (page === "model-lab") loadModelRegistry(content, "NEOBET");
    if (page === "kairo") loadModelRegistry(content, "KAIRO");
  }

  async function loadGodmodeForecasts(content) {
    const target = content.querySelector("#godmode-forecast-content");
    if (!target) return;
    const refresh = content.querySelector("[data-refresh-godmode]");
    if (refresh) refresh.onclick = () => loadGodmodeForecasts(content);
    target.replaceChildren();
    const loading = document.createElement("p"); loading.className = "fixture-message"; loading.textContent = "Loading GODMODE forecasts…"; target.append(loading);
    try {
      const response = await fetch("/api/godmode/forecasts?sport=football&limit=200", { cache: "no-store" });
      if (!response.ok) throw new Error("GODMODE forecasts unavailable");
      const result = await response.json();
      target.replaceChildren();
      const updated = document.createElement("p"); updated.className = "panel-footnote shadow-updated";
      updated.textContent = `Last refreshed ${new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" }).format(new Date(result.generated_at))} · Nigeria time (WAT)`;
      target.append(updated);
      const forecasts = Array.isArray(result.predictions) ? result.predictions : [];
      if (!forecasts.length) { const empty = document.createElement("p"); empty.className = "fixture-message"; empty.textContent = "No GODMODE forecasts are currently stored."; target.append(empty); return; }
      const now = Date.now();
      const ranked = forecasts.map((forecast) => {
        let payload = {}; try { payload = JSON.parse(forecast.probabilities_json || "{}"); } catch { payload = {}; }
        const probabilities = Object.entries(payload.probabilities || {}).map(([key, value]) => [key, Number(value)]).filter(([, value]) => Number.isFinite(value));
        const best = probabilities.sort((a, b) => b[1] - a[1])[0];
        return { forecast, best };
      }).filter((item) => item.best).sort((a, b) => {
        const aFuture = Date.parse(a.forecast.kickoff_timestamp) >= now ? 1 : 0;
        const bFuture = Date.parse(b.forecast.kickoff_timestamp) >= now ? 1 : 0;
        return bFuture - aFuture || b.best[1] - a.best[1];
      });
      const pickSection = document.createElement("section"); pickSection.className = "page-panel shadow-disclosure kairo-picks-of-day";
      const pickHeading = document.createElement("div"); pickHeading.className = "shadow-league-heading";
      const pickTitle = document.createElement("strong"); pickTitle.textContent = "GODMODE Picks of the Day";
      const dailyPicks = ranked.slice(0, 3);
      const pickBadge = document.createElement("span"); pickBadge.className = "fixture-no-bet shadow-no-bet"; pickBadge.textContent = `${dailyPicks.length} RESEARCH PICKS · NO BET`;
      pickHeading.append(pickTitle, pickBadge); pickSection.append(pickHeading);
      if (dailyPicks.length) {
        dailyPicks.forEach((daily, index) => {
          const card = document.createElement("article"); card.className = "kairo-pick-card";
          const rank = document.createElement("div"); rank.className = "eyebrow small-eyebrow"; rank.textContent = `RESEARCH PICK ${index + 1}`;
          const pickTeams = document.createElement("h2"); pickTeams.textContent = `${daily.forecast.home_team || "Home team"} vs ${daily.forecast.away_team || "Away team"}`;
          const pickOutcome = document.createElement("p"); pickOutcome.className = "shadow-model-pick"; pickOutcome.textContent = `${daily.best[0]} · ${(daily.best[1] * 100).toFixed(1)}% model probability`;
          const pickTime = document.createElement("p"); pickTime.className = "panel-footnote";
          pickTime.textContent = Number.isFinite(Date.parse(daily.forecast.kickoff_timestamp)) ? `${new Intl.DateTimeFormat("en-NG", { weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos", timeZoneName: "short" }).format(new Date(daily.forecast.kickoff_timestamp))} · Nigeria time` : "Scheduled time unavailable";
          const pickNote = document.createElement("p"); pickNote.className = "panel-footnote"; pickNote.textContent = `Competition: ${daily.forecast.competition || "Unavailable"} · GODMODE remains draft, uncalibrated, and not an approved pick.`;
          card.append(rank, pickTeams, pickOutcome, pickTime, pickNote); pickSection.append(card);
        });
      } else { const none = document.createElement("p"); none.className = "fixture-message"; none.textContent = "No eligible GODMODE estimates are available for Picks of the Day."; pickSection.append(none); }
      target.append(pickSection);
      const list = document.createElement("div"); list.className = "sports-fixture-list";
      forecasts.forEach((forecast) => {
        let payload = {}; try { payload = JSON.parse(forecast.probabilities_json || "{}"); } catch { payload = {}; }
        const probabilities = Object.entries(payload.probabilities || {}).map(([key, value]) => [key, Number(value)]).filter(([, value]) => Number.isFinite(value));
        const best = probabilities.sort((a, b) => b[1] - a[1])[0];
        const card = document.createElement("article"); card.className = "fixture-card";
        const title = document.createElement("strong"); title.textContent = `${forecast.home_team || "Home team"} vs ${forecast.away_team || "Away team"}`;
        const kickoff = Number.isFinite(Date.parse(forecast.kickoff_timestamp)) ? new Intl.DateTimeFormat("en-NG", { weekday: "short", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos", timeZoneName: "short" }).format(new Date(forecast.kickoff_timestamp)) : "Scheduled time unavailable";
        const detail = document.createElement("small"); detail.textContent = `${forecast.competition || "Competition unavailable"} · ${forecast.sport} · ${forecast.fixture_status || "scheduled"} · ${kickoff}`;
        const prediction = document.createElement("p"); prediction.className = "panel-copy"; prediction.textContent = `Leading estimate: ${best ? `${best[0]} ${(best[1] * 100).toFixed(1)}%` : "Unavailable"}`;
        const safeguard = document.createElement("small"); safeguard.className = "panel-footnote"; safeguard.textContent = `GODMODE · ${forecast.model_id} · ${forecast.decision || "NO BET"} · ${forecast.status || "draft"} · uncalibrated`;
        card.append(title, detail, prediction, safeguard); list.append(card);
      });
      target.append(list);
    } catch { target.replaceChildren(); const error = document.createElement("p"); error.className = "fixture-message"; error.textContent = "GODMODE forecasts could not be loaded. The research records remain protected and unpublished."; target.append(error); }
  }

  async function loadModelRegistry(content, platform) {
    const section = document.createElement("section");
    section.className = "page-panel model-registry-panel";
    const heading = document.createElement("h2"); heading.textContent = `${platform} model registry`;
    const note = document.createElement("p"); note.className = "panel-copy"; note.textContent = "Loading independent experimental model identities…";
    section.append(heading, note);
    const anchor = content.querySelector(platform === "NEOBET" ? "#shadow-lab-content" : "#kairo-board-content");
    if (anchor) anchor.before(section); else content.append(section);
    try {
      const response = await fetch(`/api/model-labs?platform=${platform}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Registry unavailable");
      const rows = (await response.json()).registries?.[platform] || [];
      note.textContent = `${rows.length} independent ${platform} engines. All remain experimental, draft, uncalibrated, and NO BET.`;
      const list = document.createElement("div"); list.className = "sports-fixture-list";
      rows.forEach((row) => { const card = document.createElement("article"); card.className = "fixture-card"; const title = document.createElement("strong"); title.textContent = `${row.model_name} · v${row.version}`; const detail = document.createElement("small"); detail.textContent = `${row.family} · inputs: ${row.requirements} · ${row.status} · NO BET`; const metrics = document.createElement("small"); metrics.className = "panel-footnote"; metrics.textContent = row.sample_size === null || row.sample_size === undefined ? "Evaluation pending" : `Holdout n=${row.sample_size} · accuracy ${Number(row.accuracy).toFixed(3)} · Brier ${Number(row.brier).toFixed(3)} · log loss ${Number(row.log_loss).toFixed(3)} · ECE ${Number(row.ece).toFixed(3)} · competitions ${row.eligible_competitions} eligible / ${row.skipped_competitions} skipped`; card.append(title, detail, metrics); list.append(card); });
      section.append(list);
    } catch { note.textContent = "The independent model registry is unavailable until its database migration is applied. Existing forecast safeguards remain unchanged."; }
  }

  async function loadKairoBoard(content) {
    const target = content.querySelector("#kairo-board-content");
    if (!target) return;
    const refresh = content.querySelector("[data-refresh-kairo]");
    if (refresh) refresh.onclick = () => loadKairoBoard(content);
    target.replaceChildren();
    const loading = document.createElement("p");
    loading.className = "fixture-message";
    loading.textContent = "Loading public KAIRO forecasts…";
    target.append(loading);
    try {
      const response = await fetch("/api/kairo", { cache: "no-store" });
      if (!response.ok) throw new Error("KAIRO forecasts unavailable");
      const result = await response.json();
      target.replaceChildren();
      const updated = document.createElement("p");
      updated.className = "panel-footnote shadow-updated";
      updated.textContent = `Last refreshed ${new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" }).format(new Date(result.generated_at))} · Nigeria time (WAT)`;
      target.append(updated);
      const matches = Array.isArray(result.forecasts) ? result.forecasts : [];
      if (!matches.length) {
        const empty = document.createElement("p");
        empty.className = "fixture-message";
        empty.textContent = "No existing KAIRO forecasts are available for the upcoming fixtures. The full schedule is shown below.";
        target.append(empty);
      }
      // Best Pick is one strongest lean; Pick of the Day is one strongest qualified lean.
      // These are experimental model probabilities, not calibrated betting recommendations.
      const now = Date.now();
      const rankedForecasts = matches
        .filter((match) => match.probabilities &&
          Number.isFinite(Date.parse(match.scheduled_at)) && Date.parse(match.scheduled_at) > now &&
          ["home", "draw", "away"].every((key) => Number.isFinite(match.probabilities[key]) &&
            match.probabilities[key] >= 0 && match.probabilities[key] <= 1))
        .map((match) => {
          const outcome = ["home", "draw", "away"].reduce(
            (best, key) => match.probabilities[key] > match.probabilities[best] ? key : best, "home");
          return { match, outcome, probability: match.probabilities[outcome] };
        })
        .sort((a, b) => b.probability - a.probability ||
          Date.parse(a.match.scheduled_at) - Date.parse(b.match.scheduled_at));

      const outcomeName = (item) => item.outcome === "home" ? item.match.home_team :
        item.outcome === "away" ? item.match.away_team : "Draw";
      const formatKickoff = (item) => Number.isFinite(Date.parse(item.match.scheduled_at))
        ? new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(item.match.scheduled_at)) + " WAT"
        : "Kickoff unavailable";

      const bestSection = document.createElement("section");
      bestSection.className = "page-panel shadow-disclosure kairo-best-pick";
      const bestHeading = document.createElement("div");
      bestHeading.className = "shadow-league-heading";
      const bestTitle = document.createElement("strong");
      bestTitle.textContent = "KAIRO Best Pick";
      const bestBadge = document.createElement("span");
      bestBadge.className = "fixture-no-bet shadow-no-bet";
      bestBadge.textContent = "SINGLE STRONGEST LEAN · NO BET";
      bestHeading.append(bestTitle, bestBadge);
      bestSection.append(bestHeading);
      if (rankedForecasts.length) {
        const leader = rankedForecasts[0];
        const bestTeams = document.createElement("h2");
        bestTeams.textContent = `${leader.match.home_team} vs ${leader.match.away_team}`;
        const bestOutcome = document.createElement("p");
        bestOutcome.className = "shadow-model-pick";
        bestOutcome.textContent = `${outcomeName(leader)} · ${(leader.probability * 100).toFixed(1)}% model probability`;
        const bestTime = document.createElement("p");
        bestTime.className = "panel-footnote";
        bestTime.textContent = formatKickoff(leader);
        const bestNote = document.createElement("p");
        bestNote.className = "panel-footnote";
        bestNote.textContent = leader.probability >= 0.65
          ? "This is the single strongest eligible KAIRO outcome. Experimental and uncalibrated; NO BET."
          : "Strongest available lean, but below the 65% Pick of the Day qualification threshold. NO BET.";
        bestSection.append(bestTeams, bestOutcome, bestTime, bestNote);
      } else {
        const none = document.createElement("p");
        none.className = "fixture-message";
        none.textContent = "No eligible KAIRO probability set is available for a Best Pick.";
        bestSection.append(none);
      }
      target.append(bestSection);

      // Keep Best Pick as the single leader, then show a separate ranked shortlist.
      // A maximum of three may qualify; the list is shorter when evidence is insufficient.
      const qualifiedPicks = rankedForecasts.filter((item) => item.probability >= 0.65).slice(0, 3);
      const picksSection = document.createElement("section");
      picksSection.className = "page-panel shadow-disclosure kairo-picks-of-day";
      const picksHeading = document.createElement("div");
      picksHeading.className = "shadow-league-heading";
      const picksTitle = document.createElement("strong");
      picksTitle.textContent = "KAIRO Multiple Strongest Picks";
      const picksBadge = document.createElement("span");
      picksBadge.className = "fixture-no-bet shadow-no-bet";
      picksBadge.textContent = `${qualifiedPicks.length} QUALIFYING PICKS · NO BET`;
      picksHeading.append(picksTitle, picksBadge);
      const thresholdNote = document.createElement("p");
      thresholdNote.className = "panel-footnote";
      thresholdNote.textContent = "Ranked by KAIRO's leading 1X2 model probability. Minimum display threshold: 65%. Maximum: three selections; no quota is forced.";
      picksSection.append(picksHeading, thresholdNote);

      if (qualifiedPicks.length) {
        const picksList = document.createElement("div");
        picksList.className = "sports-fixture-list";
        qualifiedPicks.forEach((item, index) => {
          const card = document.createElement("article");
          card.className = "fixture-card kairo-pick-card";
          const rank = document.createElement("div");
          rank.className = "eyebrow small-eyebrow";
          rank.textContent = `RANK #${index + 1} · KAIRO STRONGEST LEAN`;
          const teams = document.createElement("strong");
          teams.textContent = `${item.match.home_team || "Home team"} vs ${item.match.away_team || "Away team"}`;
          const selection = document.createElement("p");
          selection.className = "shadow-model-pick";
          selection.textContent = `${outcomeName(item)} · ${(item.probability * 100).toFixed(1)}% model probability`;
          const competition = document.createElement("small");
          competition.textContent = item.match.competition || "Competition unavailable";
          const kickoff = document.createElement("time");
          kickoff.className = "kairo-pick-time";
          kickoff.dateTime = item.match.scheduled_at;
          kickoff.textContent = formatKickoff(item);
          const safeguard = document.createElement("small");
          safeguard.className = "panel-footnote";
          safeguard.textContent = "EXPERIMENTAL · UNCALIBRATED · NO BET";
          card.append(rank, teams, selection, competition, kickoff, safeguard);
          picksList.append(card);
        });
        picksSection.append(picksList);
      } else {
        const none = document.createElement("p");
        none.className = "fixture-message";
        none.textContent = "NO QUALIFYING PICKS — no upcoming KAIRO 1X2 forecast currently reaches 65%. No selection is forced.";
        picksSection.append(none);
      }
      const qualificationCaveat = document.createElement("p");
      qualificationCaveat.className = "panel-footnote";
      qualificationCaveat.textContent = "These are experimental, uncalibrated model estimates. The 65% display threshold is not a validated performance guarantee; every selection remains NO BET.";
      picksSection.append(qualificationCaveat);
      target.append(picksSection);

      // Only show upcoming scheduled fixtures that have an actual KAIRO forecast.
      const scheduleSection = document.createElement("section");
      scheduleSection.className = "page-panel shadow-disclosure kairo-schedule";
      const scheduleHeading = document.createElement("div");
      scheduleHeading.className = "shadow-league-heading";
      const scheduleTitle = document.createElement("strong");
      scheduleTitle.textContent = "Upcoming KAIRO-Forecast Matches";
      const scheduleCount = document.createElement("span");
      scheduleCount.className = "fixture-no-bet";
      const scheduledFixtures = (Array.isArray(result.fixtures) ? result.fixtures : [])
        .filter((fixture) => fixture && fixture.status === "scheduled" &&
          Number.isFinite(Date.parse(fixture.scheduled_at)) &&
          matches.some((forecast) => forecast.fixture_id === fixture.fixture_id &&
            forecast.probabilities && ["home", "draw", "away"].every((key) =>
              Number.isFinite(forecast.probabilities[key]) &&
              forecast.probabilities[key] >= 0 && forecast.probabilities[key] <= 1)))
        .sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at));
      scheduleCount.textContent = `${scheduledFixtures.length} FORECASTED MATCHES`;
      scheduleHeading.append(scheduleTitle, scheduleCount);
      const scheduleNote = document.createElement("p");
      scheduleNote.className = "panel-footnote";
      scheduleNote.textContent = "Only upcoming fixtures with a valid KAIRO forecast are shown. Fixtures without a KAIRO forecast are hidden.";
      scheduleSection.append(scheduleHeading, scheduleNote);
      if (!scheduledFixtures.length) {
        const none = document.createElement("p");
        none.className = "fixture-message";
        none.textContent = "No upcoming fixtures currently have a valid KAIRO forecast.";
        scheduleSection.append(none);
      } else {
        const scheduleList = document.createElement("div");
        scheduleList.className = "sports-fixture-list";
        scheduledFixtures.forEach((fixture) => {
          const card = document.createElement("article");
          card.className = "fixture-card";
          const teams = document.createElement("strong");
          teams.textContent = `${fixture.home_team} vs ${fixture.away_team}`;
          const meta = document.createElement("small");
          meta.textContent = `${fixture.competition || "Competition unavailable"} · KAIRO forecast available · NO BET`;
          const kickoff = document.createElement("time");
          kickoff.dateTime = fixture.scheduled_at;
          kickoff.textContent = new Intl.DateTimeFormat("en-GB", {
            timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short",
            year: "numeric", hour: "2-digit", minute: "2-digit"
          }).format(new Date(fixture.scheduled_at)) + " WAT";
          card.append(teams, meta, kickoff);
          scheduleList.append(card);
        });
        scheduleSection.append(scheduleList);
      }
      target.append(scheduleSection);
      const allSection = document.createElement("section");
      allSection.className = "page-panel kairo-all-predictions";
      const allHeading = document.createElement("div");
      allHeading.className = "shadow-league-heading";
      const allTitle = document.createElement("strong");
      allTitle.textContent = "All KAIRO Predictions";
      const allBadge = document.createElement("span");
      allBadge.className = "fixture-no-bet shadow-no-bet";
      allBadge.textContent = `${matches.length} MATCHES · NO BET`;
      allHeading.append(allTitle, allBadge);
      const allNote = document.createElement("p");
      allNote.className = "panel-footnote";
      allNote.textContent = "Every available KAIRO forecast is shown for research. Probabilities are independent estimates, not approved picks.";
      const allList = document.createElement("div");
      allList.className = "sports-fixture-list";
      matches.forEach((match) => {
        const card = document.createElement("article");
        card.className = "fixture-card kairo-prediction-card";
        const title = document.createElement("strong");
        title.textContent = `${match.home_team || "Home team"} vs ${match.away_team || "Away team"}`;
        const meta = document.createElement("small");
        meta.textContent = `${match.competition || "Competition unavailable"} · ${formatKickoff({ match })}`;
        const probabilities = document.createElement("p");
        probabilities.className = "panel-copy";
        const values = match.probabilities || {};
        const leadingOutcome = ["home", "draw", "away"].reduce((best, key) => Number(values[key]) > Number(values[best]) ? key : best, "home");
        const outcomeLabel = leadingOutcome === "home" ? "Home win" : leadingOutcome === "away" ? "Away win" : "Draw";
        probabilities.textContent = `${outcomeLabel} · ${(Number(values[leadingOutcome]) * 100).toFixed(1)}% model probability`;
        const status = document.createElement("small");
        status.className = "panel-footnote";
        status.textContent = "KAIRO · EXPERIMENTAL · NO BET · UNCALIBRATED";
        card.append(title, meta, probabilities, status);
        allList.append(card);
      });
      allSection.append(allHeading, allNote, allList);
      target.append(allSection);
    } catch {
      const error = document.createElement("p");
      error.className = "fixture-message fixture-error";
      error.textContent = "KAIRO forecasts could not be loaded. Please try again later.";
      target.replaceChildren(error);
    }
  }

  async function loadShadowLab(content) {
    const target = content.querySelector("#shadow-lab-content");
    if (!target) return;
    const refreshButton = content.querySelector("[data-refresh-shadow]");
    if (refreshButton) refreshButton.onclick = () => loadShadowLab(content);
    target.replaceChildren();
    const loading = document.createElement("p");
    loading.className = "fixture-message";
    loading.textContent = "Loading today’s football forecasts…";
    target.append(loading);
    try {
      const dayStart = new Date();
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(dayStart);
      dayEnd.setDate(dayEnd.getDate() + 1);
      const params = new URLSearchParams({ from: dayStart.toISOString(), to: dayEnd.toISOString() });
      const response = await fetch(`/api/shadow-lab?${params}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Experiment data unavailable");
      const result = await response.json();
      target.replaceChildren();
      const updated = document.createElement("p");
      updated.className = "panel-footnote shadow-updated";
      updated.textContent = `Today’s local match window · Results calculated ${new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: TIME_ZONE }).format(new Date(result.generated_at))} WAT`;
      target.append(updated);
      const leagues = Array.isArray(result.leagues) ? result.leagues : [];
      if (!leagues.length) {
        const empty = document.createElement("p");
        empty.className = "fixture-message";
        empty.textContent = "No football forecast data is available yet.";
        target.append(empty);
        return;
      }
      const percentage = (value) => Number.isFinite(value) ? `${(value * 100).toFixed(2)}%` : "—";
      const score = (value) => Number.isFinite(value) ? value.toFixed(4) : "—";
      const metrics = [
        ["SETTLED FORECASTS", (league) => league.metrics?.settled_matches ?? 0],
        ["ACCURACY", (league) => percentage(league.metrics?.accuracy)],
        ["MULTICLASS BRIER · LOWER IS BETTER", (league) => score(league.metrics?.multiclass_brier_score)],
        ["LOG LOSS · LOWER IS BETTER", (league) => score(league.metrics?.log_loss)],
        ["MEAN ONE-VS-REST ECE", (league) => percentage(league.metrics?.mean_one_vs_rest_ece)],
      ];
      for (const league of leagues) {
        const section = document.createElement("section");
        section.className = "page-panel shadow-league";
        const heading = document.createElement("div");
        heading.className = "shadow-league-heading";
        const title = document.createElement("h2");
        title.textContent = league.competition || "Football competition";
        const status = document.createElement("span");
        status.className = "fixture-no-bet shadow-no-bet";
        status.textContent = league.model_status?.startsWith("no eligible") ? "NO MODEL · NO BET" : "UNVERIFIED · NO BET";
        heading.append(title, status);
        section.append(heading);

        const metricGrid = document.createElement("div");
        metricGrid.className = "shadow-metric-grid";
        for (const [label, getValue] of metrics) {
          const card = document.createElement("article");
          card.className = "shadow-metric";
          const name = document.createElement("span");
          name.textContent = label;
          const value = document.createElement("strong");
          value.textContent = String(getValue(league));
          card.append(name, value);
          metricGrid.append(card);
        }
        section.append(metricGrid);
        const count = league.metrics?.settled_matches || 0;
        const sampleNote = document.createElement("p");
        sampleNote.className = "panel-footnote";
        sampleNote.textContent = count ? `Scored on ${count} settled model forecasts. These descriptive metrics do not establish betting value or certainty.` : "No model forecasts have settled yet. Scores will appear after results are synced.";
        section.append(sampleNote);

        const upcoming = Array.isArray(league.upcoming) ? league.upcoming : [];
        const upcomingHeading = document.createElement("h3");
        upcomingHeading.className = "shadow-subheading";
        upcomingHeading.textContent = `Today’s fixtures and estimates (${upcoming.length})`;
        section.append(upcomingHeading);
        if (!upcoming.length) {
          const none = document.createElement("p");
          none.className = "fixture-message";
          none.textContent = "No fixtures were found for this competition today.";
          section.append(none);
        } else {
          const list = document.createElement("div");
          list.className = "shadow-forecast-list";
          for (const match of upcoming) {
            const card = document.createElement("article");
            card.className = "shadow-forecast-card";
            const teams = document.createElement("strong");
            teams.textContent = `${match.home_team || "Home"} vs ${match.away_team || "Away"}`;
            const date = document.createElement("time");
            date.dateTime = match.scheduled_at;
            date.textContent = Number.isFinite(Date.parse(match.scheduled_at))
              ? `${new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: TIME_ZONE }).format(new Date(match.scheduled_at))} WAT`
              : "Kickoff unavailable";
            const forecastCopy = document.createElement("div");
            forecastCopy.className = "shadow-forecast-copy";
            const modelPick = document.createElement("p");
            modelPick.className = "shadow-model-pick";
            const probabilities = document.createElement("p");
            if (match.probabilities && ["home", "draw", "away"].includes(match.experimental_selection)) {
              const choices = [
                { key: "home", label: match.home_team || "Home" },
                { key: "draw", label: "Draw" },
                { key: "away", label: match.away_team || "Away" },
              ];
              const best = choices.find((choice) => choice.key === match.experimental_selection);
              modelPick.textContent = `Model forecast: ${best.label} · ${percentage(match.probabilities[best.key])}`;
              probabilities.textContent = `Estimated probabilities · Home ${percentage(match.probabilities.home)} · Draw ${percentage(match.probabilities.draw)} · Away ${percentage(match.probabilities.away)}`;
            } else {
              modelPick.textContent = "No forecast available.";
              probabilities.textContent = match.reason || "Data or model checks failed · NO BET";
            }
            forecastCopy.append(modelPick, probabilities);
            const noBet = document.createElement("span");
            noBet.className = "fixture-no-bet shadow-no-bet";
            noBet.textContent = "UNVERIFIED · NO BET";
            card.append(teams, date, forecastCopy, noBet);
            list.append(card);
          }
          section.append(list);
        }

        target.append(section);
      }
    } catch {
      const error = document.createElement("p");
      error.className = "fixture-message fixture-error";
      error.textContent = "Football forecasts could not be loaded. Please try again later.";
      target.replaceChildren(error);
    }
  }

  async function loadOverviewLineup() {
    const target = document.getElementById("overview-lineup");
    if (!target) return;
    target.replaceChildren();
    const loading = document.createElement("p");
    loading.className = "fixture-message";
    loading.textContent = "Loading today’s experimental lineups…";
    target.append(loading);
    try {
      const dayStart = new Date();
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(dayStart);
      dayEnd.setDate(dayEnd.getDate() + 1);
      const params = new URLSearchParams({ from: dayStart.toISOString(), to: dayEnd.toISOString() });
      const response = await fetch(`/api/shadow-lab?${params}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Overview forecasts unavailable");
      const result = await response.json();
      const matches = (Array.isArray(result.leagues) ? result.leagues : []).flatMap((league) =>
        (Array.isArray(league.upcoming) ? league.upcoming : []).map((match) => ({ ...match, competition: league.competition })));
      const overviewStats = document.querySelectorAll(".stats-grid")[0]?.children;
      if (overviewStats?.length >= 2) {
        overviewStats[0].querySelector(".stat-value").textContent = String(matches.length);
        overviewStats[0].querySelector(".stat-foot").textContent = "Experimental NO BET lineups";
        const probabilities = matches.flatMap((match) => match.probabilities ? Object.values(match.probabilities).filter(Number.isFinite) : []);
        const best = probabilities.length ? Math.max(...probabilities) : null;
        overviewStats[1].querySelector(".stat-value").textContent = best === null ? "—%" : `${(best * 100).toFixed(1)}%`;
        overviewStats[1].querySelector(".stat-foot").textContent = "Unverified model estimate";
      }
      document.querySelectorAll(".sport-tab").forEach((tab) => {
        const count = tab.dataset.sport === "football" ? matches.length : 0;
        tab.querySelector("span").textContent = tab.dataset.sport === "all" ? matches.length : count;
      });
      target.replaceChildren();
      const heading = document.createElement("div");
      heading.className = "panel-heading";
      const title = document.createElement("h3");
      title.textContent = `Today’s experimental lineups (${matches.length})`;
      const note = document.createElement("span");
      note.className = "fixture-no-bet shadow-no-bet";
      note.textContent = "UNVERIFIED · NO BET";
      heading.append(title, note);
      target.append(heading);
      bindOverviewTabs();
      if (!matches.length) {
        const empty = document.createElement("p");
        empty.className = "fixture-message";
        empty.textContent = "No eligible experimental football lineups are available for today. All selections remain NO BET.";
        target.append(empty);
        return;
      }
      const list = document.createElement("div");
      list.className = "shadow-forecast-list";
      for (const match of matches.slice(0, 30)) {
        const card = document.createElement("article");
        card.className = "shadow-forecast-card";
        card.dataset.sport = "football";
        const teams = document.createElement("strong");
        teams.textContent = `${match.home_team || "Home"} vs ${match.away_team || "Away"}`;
        const time = document.createElement("time");
        time.dateTime = match.scheduled_at;
        time.textContent = `${match.competition || "Football"} · ${Number.isFinite(Date.parse(match.scheduled_at)) ? `${new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: TIME_ZONE }).format(new Date(match.scheduled_at))} WAT` : "Kickoff unavailable"}`;
        const copy = document.createElement("div");
        copy.className = "shadow-forecast-copy";
        const forecast = document.createElement("p");
        forecast.className = "shadow-model-pick";
        if (match.probabilities && ["home", "draw", "away"].includes(match.experimental_selection)) {
          const selected = match.experimental_selection === "home" ? match.home_team : match.experimental_selection === "away" ? match.away_team : "Draw";
          forecast.textContent = `Model forecast: ${selected} · ${(match.probabilities[match.experimental_selection] * 100).toFixed(2)}%`;
        } else forecast.textContent = "No forecast available.";
        const reason = document.createElement("p");
        reason.textContent = match.reason || "Experimental estimate only; NO BET.";
        copy.append(forecast, reason);
        const badge = document.createElement("span");
        badge.className = "fixture-no-bet shadow-no-bet";
        badge.textContent = "NO BET";
        card.append(teams, time, copy, badge);
        list.append(card);
      }
      target.append(list);
    } catch {
      const error = document.createElement("p");
      error.className = "fixture-message fixture-error";
      error.textContent = "Today’s experimental lineups could not be loaded. They remain NO BET.";
      target.replaceChildren(error);
    }
  }

  function bindOverviewTabs() {
    document.querySelectorAll(".sport-tab").forEach((tab) => {
      tab.onclick = () => {
        document.querySelectorAll(".sport-tab").forEach((other) => {
          const selected = other === tab;
          other.classList.toggle("selected", selected);
          other.setAttribute("aria-selected", String(selected));
        });
        const filter = tab.dataset.sport;
        const target = document.getElementById("overview-lineup");
        target.querySelectorAll(".shadow-forecast-card").forEach((card) => {
          card.hidden = filter !== "all" && card.dataset.sport !== filter;
        });
        let notice = target.querySelector(".sport-filter-empty");
        if (filter === "basketball") {
          if (!notice) {
            notice = document.createElement("p");
            notice.className = "fixture-message sport-filter-empty";
            target.append(notice);
          }
          notice.textContent = "Basketball fixture data is hidden pending provider public-display permission. No basketball selections are published. NO BET.";
        } else if (notice) {
          notice.remove();
        }
      };
    });
  }

  async function loadBasketballExperiment(content) {
    const target = content.querySelector("#basketball-shadow-content");
    if (!target) return;
    const refresh = content.querySelector("[data-refresh-basketball-experiment]");
    if (refresh) refresh.onclick = () => loadBasketballExperiment(content);
    target.replaceChildren();
    const loading = document.createElement("p");
    loading.className = "fixture-message";
    loading.textContent = "Loading today’s NBA experimental estimates…";
    target.append(loading);
    try {
      const dayStart = new Date();
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(dayStart);
      dayEnd.setDate(dayEnd.getDate() + 1);
      const params = new URLSearchParams({ from: dayStart.toISOString(), to: dayEnd.toISOString() });
      const response = await fetch(`/api/basketball-shadow-lab?${params}`, { cache: "no-store" });
      if (!response.ok) throw new Error("NBA experiment unavailable");
      const result = await response.json();
      target.replaceChildren();
      if (!result.enabled) {
        const locked = document.createElement("p");
        locked.className = "fixture-message";
        locked.textContent = result.reason || "Public experimental estimates are unavailable; NO BET.";
        target.append(locked);
        return;
      }

      const summary = document.createElement("div");
      summary.className = "shadow-metric-grid";
      const metrics = [
        ["SETTLED SHADOW FORECASTS", result.metrics?.settled_forecasts ?? 0],
        ["ACCURACY", Number.isFinite(result.metrics?.accuracy) ? `${(result.metrics.accuracy * 100).toFixed(2)}%` : "—"],
        ["BRIER · LOWER IS BETTER", Number.isFinite(result.metrics?.brier_score) ? result.metrics.brier_score.toFixed(4) : "—"],
        ["LOG LOSS · LOWER IS BETTER", Number.isFinite(result.metrics?.log_loss) ? result.metrics.log_loss.toFixed(4) : "—"],
        ["ECE · LOWER IS BETTER", Number.isFinite(result.metrics?.ece) ? `${(result.metrics.ece * 100).toFixed(2)}%` : "—"],
      ];
      for (const [label, metric] of metrics) {
        const card = document.createElement("article");
        card.className = "shadow-metric";
        const name = document.createElement("span");
        name.textContent = label;
        const value = document.createElement("strong");
        value.textContent = String(metric);
        card.append(name, value);
        summary.append(card);
      }
      target.append(summary);

      const count = result.metrics?.settled_forecasts ?? 0;
      const note = document.createElement("p");
      note.className = "panel-footnote";
      note.textContent = `${result.monitoring_status || "PROVISIONAL_SHADOW_SAMPLE"} · ${count} forecasts settled before tip-off; 100 is a monitoring threshold only, not approval. Model is uncalibrated; probabilities are not certainty labels.`;
      target.append(note);

      const matches = Array.isArray(result.upcoming) ? result.upcoming : [];
      const heading = document.createElement("h3");
      heading.className = "shadow-subheading";
      heading.textContent = `Today’s NBA experimental estimates (${matches.length})`;
      target.append(heading);
      if (!matches.length) {
        const none = document.createElement("p");
        none.className = "fixture-message";
        none.textContent = "No eligible NBA estimates for today. Fixtures remain NO BET when no current, good-quality forecast passes the safeguards.";
        target.append(none);
        return;
      }

      const list = document.createElement("div");
      list.className = "shadow-forecast-list";
      for (const match of matches) {
        const card = document.createElement("article");
        card.className = "shadow-forecast-card";
        const title = document.createElement("strong");
        title.textContent = `${match.home_team || "Home"} vs ${match.away_team || "Away"}`;
        const time = document.createElement("time");
        time.dateTime = match.scheduled_at;
        time.textContent = Number.isFinite(Date.parse(match.scheduled_at))
          ? `${new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: TIME_ZONE }).format(new Date(match.scheduled_at))} WAT`
          : "Tip-off unavailable";
        const estimate = document.createElement("p");
        estimate.className = "shadow-model-pick";
        const selectedTeam = match.estimated_selection === "home" ? match.home_team : match.away_team;
        estimate.textContent = `Experimental model pick: ${selectedTeam} · ${Number.isFinite(match.estimated_probability) ? `${(match.estimated_probability * 100).toFixed(2)}%` : "—"}`;
        const probabilities = document.createElement("p");
        probabilities.textContent = `Home win ${Number.isFinite(match.home_probability) ? `${(match.home_probability * 100).toFixed(2)}%` : "—"} · Away win ${Number.isFinite(match.away_probability) ? `${(match.away_probability * 100).toFixed(2)}%` : "—"}`;
        const badge = document.createElement("span");
        badge.className = "fixture-no-bet shadow-no-bet";
        badge.textContent = "NO BET · EXPERIMENTAL";
        card.append(title, time, estimate, probabilities, badge);
        list.append(card);
      }
      target.append(list);
    } catch {
      const error = document.createElement("p");
      error.className = "fixture-message fixture-error";
      error.textContent = "NBA experimental estimates could not be loaded. Fixtures remain NO BET.";
      target.replaceChildren(error);
    }
  }

  async function loadSportFixtures(content, sport) {
    const list = content.querySelector(`#${sport}-fixture-list`);
    if (!list) return;

    const refreshButton = content.querySelector(`[data-refresh-${sport}]`);
    if (refreshButton) {
      refreshButton.onclick = () => loadSportFixtures(content, sport);
    }

    list.replaceChildren();
    const loading = document.createElement("p");
    loading.className = "fixture-message";
    loading.textContent = `Loading upcoming ${sport} fixtures…`;
    list.append(loading);

    try {
      const apiUrl = new URL("/api/fixtures", window.location.origin);
      apiUrl.searchParams.set("sport", sport);
      const response = await fetch(apiUrl.toString(), { cache: "no-store", headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error("Fixture service unavailable");
      const result = await response.json();
      if (sport === "basketball" && result.enabled === false) {
        const notice = document.createElement("p");
        notice.className = "fixture-message";
        notice.textContent = result.reason || result.publication_status ||
          "Basketball fixtures are temporarily hidden pending provider public-display permission. All selections remain NO BET.";
        list.replaceChildren(notice);
        return;
      }
      const fixtures = (Array.isArray(result.fixtures) ? result.fixtures : [])
        .filter((fixture) => fixture && typeof fixture === "object" && fixture.sport === sport && fixture.status === "scheduled" && typeof fixture.scheduled_at === "string" && Number.isFinite(Date.parse(fixture.scheduled_at)) && Date.parse(fixture.scheduled_at) > Date.now())
        .sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at));

      if (!fixtures.length) {
        const empty = document.createElement("p");
        empty.className = "fixture-message";
        empty.textContent = `No upcoming ${sport} fixtures are available in the current feed.`;
        list.replaceChildren(empty);
        return;
      }

      const formatter = new Intl.DateTimeFormat("en-NG", {
        weekday: "short", year: "numeric", month: "short", day: "numeric",
        hour: "numeric", minute: "2-digit", timeZone: TIME_ZONE, timeZoneName: "short",
      });
      const cards = document.createDocumentFragment();
      fixtures.forEach((fixture) => {
        const card = document.createElement("article");
        card.className = "fixture-card";
        card.tabIndex = 0;
        card.setAttribute("role", "button");
        card.setAttribute("aria-label", `View match analysis: ${fixture.home_team || "Home team"} versus ${fixture.away_team || "Away team"}`);
        const openAnalysis = () => {
          selectedFixture = fixture;
          showPage("match-analysis");
        };
        card.addEventListener("click", openAnalysis);
        card.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openAnalysis();
          }
        });

        const meta = document.createElement("div");
        meta.className = "fixture-card-meta";
        const competition = document.createElement("span");
        competition.className = "fixture-competition";
        competition.textContent = fixture.competition || (sport === "basketball" ? "Basketball" : "Football");
        const status = document.createElement("span");
        status.className = "fixture-status";
        status.textContent = "Scheduled";
        meta.append(competition, status);

        const teams = document.createElement("div");
        teams.className = "fixture-teams";
        const home = document.createElement("strong");
        home.textContent = fixture.home_team || "Home team";
        const versus = document.createElement("span");
        versus.className = "fixture-versus";
        versus.textContent = "vs";
        const away = document.createElement("strong");
        away.textContent = fixture.away_team || "Away team";
        teams.append(home, versus, away);

        const certainty = window.NeoBet.getCertainty({
          noBetReason: "No calibrated prediction is available for this fixture",
        });
        const decision = document.createElement("div");
        decision.className = "fixture-decision";
        const badge = document.createElement("span");
        badge.className = "fixture-no-bet";
        badge.textContent = certainty.label;
        badge.setAttribute("aria-label", `${certainty.label}: ${certainty.reason}`);
        const reason = document.createElement("span");
        reason.className = "fixture-no-bet-reason";
        reason.textContent = sport === "basketball"
          ? "No calibrated basketball prediction is available"
          : certainty.reason;
        decision.append(badge, reason);

        const kickoff = document.createElement("time");
        kickoff.className = "fixture-kickoff";
        kickoff.dateTime = fixture.scheduled_at;
        kickoff.textContent = formatter.format(new Date(fixture.scheduled_at));

        card.append(meta, teams, decision, kickoff);
        cards.append(card);
      });
      list.replaceChildren(cards);
    } catch {
      const error = document.createElement("p");
      error.className = "fixture-message fixture-error";
      error.textContent = "Fixtures could not be loaded. Please try again.";
      const retry = document.createElement("button");
      retry.className = "text-button";
      retry.type = "button";
      retry.textContent = "Retry";
      retry.addEventListener("click", () => loadSportFixtures(content, sport));
      list.replaceChildren(error, retry);
    }
  }

  function pageHeading(kicker, title, description) {
    const intro = document.createElement("div"); intro.className = "page-intro";
    const copy = document.createElement("div");
    const eyebrow = document.createElement("div"); eyebrow.className = "eyebrow"; eyebrow.textContent = kicker;
    const heading = document.createElement("h1"); heading.textContent = title;
    const subhead = document.createElement("p"); subhead.className = "subhead"; subhead.textContent = description;
    copy.append(eyebrow, heading, subhead); intro.append(copy); return intro;
  }

  function pagePanel(title, body) {
    const panel = document.createElement("section"); panel.className = "page-panel";
    const heading = document.createElement("h2"); heading.textContent = title; panel.append(heading);
    if (body) { const copy = document.createElement("p"); copy.className = "panel-copy"; copy.textContent = body; panel.append(copy); }
    return panel;
  }

  async function loadPerformance(content) {
    const heading = pageHeading("TRACK RECORD", "Performance", "A transparent record of published predictions and settled outcomes.");
    content.replaceChildren(heading, pagePanel("Loading performance", "Reading published prediction and settlement records…"));
    try {
      const response = await fetch("/api/performance", { cache: "no-store" });
      if (!response.ok) throw new Error("Performance unavailable");
      const result = await response.json();
      const predictions = result.predictions || [];
      const reported = result.metrics?.all || {};
      const settled = predictions.filter((item) => ["win", "loss", "push", "void"].includes(item.settlement_result));
      const decided = settled.filter((item) => ["win", "loss"].includes(item.settlement_result));
      const wins = decided.filter((item) => item.settlement_result === "win").length;
      const pushesVoids = settled.length - decided.length;
      const accuracy = decided.length ? `${((wins / decided.length) * 100).toFixed(1)}%` : "—";
      const stats = document.createElement("section"); stats.className = "stats-grid page-stats";
      [["PUBLISHED PREDICTIONS", predictions.length, "Published records"], ["SETTLED PREDICTIONS", settled.length, "Verified outcomes"], ["ACCURACY", accuracy, "Wins / (wins + losses); pushes and voids excluded"], ["BRIER SCORE", Number.isFinite(reported.brier_score) ? reported.brier_score.toFixed(4) : "—", "Lower is better; verified win/loss sample only"], ["LOG LOSS / ECE", Number.isFinite(reported.log_loss) ? `${reported.log_loss.toFixed(4)} / ${(reported.ece * 100).toFixed(2)}%` : "—", "Lower is better; no result means no metric"], ["PUSH / VOID", pushesVoids, "Excluded from accuracy"], ["STATUS", settled.length ? "TRACKING" : "WAITING", "No predictions are fabricated"]].forEach(([label, value, foot]) => {
        const card = document.createElement("article"); card.className = "stat-card";
        const name = document.createElement("div"); name.className = "stat-heading"; name.textContent = label;
        const number = document.createElement("div"); number.className = "stat-value"; number.textContent = String(value);
        const detail = document.createElement("div"); detail.className = "stat-foot muted"; detail.textContent = foot;
        card.append(name, number, detail); stats.append(card);
      });
      const panel = pagePanel("Published prediction record", settled.length ? "Settled results are shown only after a verified outcome is recorded." : "No published or settled predictions are available yet. The system will show records here when they exist.");
      const windows = document.createElement("p"); windows.className = "panel-footnote";
      const last30 = result.metrics?.last_30_days?.sample_size || 0; const last90 = result.metrics?.last_90_days?.sample_size || 0;
      windows.textContent = `Settled samples: all ${reported.sample_size || 0} · last 30 days ${last30} · last 90 days ${last90}. Model/competition comparisons appear only when the API has settled records.`;
      panel.append(windows);
      (result.models || []).forEach((model) => {
        const line = document.createElement("p"); line.className = "panel-footnote";
        line.textContent = `${model.model_name} · ${model.sport} · ${model.competition} · n=${model.metrics?.sample_size || 0} · accuracy ${Number.isFinite(model.metrics?.accuracy) ? `${(model.metrics.accuracy * 100).toFixed(1)}%` : "—"} · ${model.metrics?.status || "NO_SETTLED_RESULTS"}`;
        panel.append(line);
      });
      content.replaceChildren(heading, stats, panel);
    } catch { content.replaceChildren(heading, pagePanel("Performance unavailable", "The performance service could not be reached. No results are being inferred.")); }
  }

  async function loadAudit(content) {
    const heading = pageHeading("PERMANENT RECORD", "Prediction history", "Immutable prediction records, daily NO PICK snapshots, and verified settlements.");
    content.replaceChildren(heading, pagePanel("Loading prediction history", "Reading original probabilities, model versions, fixture results, and daily records…"));
    try {
      const response = await fetch("/api/prediction-history", { cache: "no-store" });
      if (!response.ok) throw new Error("History unavailable");
      const result = await response.json();
      const records = result.records || [];
      const daily = result.daily_records || [];
      const panel = pagePanel("Prediction history", records.length || daily.length ? "Original records are retained. Pending, draft, NO PICK, and verified outcomes are not conflated." : "No prediction history is recorded yet. Draft forecasts and daily NO PICK snapshots will appear here when present.");
      const note = document.createElement("p"); note.className = "panel-footnote";
      note.textContent = result.settlement_policy || "Only verified final scores may settle a prediction."; panel.append(note);
      if (daily.length) {
        const dailyTitle = document.createElement("h3"); dailyTitle.textContent = "Daily snapshots"; panel.append(dailyTitle);
        daily.slice(0, 30).forEach((record) => {
          const row = document.createElement("article"); row.className = "fixture-card";
          const title = document.createElement("strong"); title.textContent = `${record.pick_date} · ${record.status === "no_pick" ? "NO PICK" : `${record.home_team || "Home"} vs ${record.away_team || "Away"}`}`;
          const detail = document.createElement("small"); detail.textContent = `${record.model_name || "No model"} · probability ${Number.isFinite(Number(record.probability)) ? `${(Number(record.probability) * 100).toFixed(2)}%` : "—"} · immutable snapshot`;
          row.append(title, detail); panel.append(row);
        });
      }
      if (records.length) {
        const historyTitle = document.createElement("h3"); historyTitle.textContent = "Prediction records"; panel.append(historyTitle);
        const list = document.createElement("div"); list.className = "sports-fixture-list";
        records.slice(0, 100).forEach((record) => {
          const row = document.createElement("article"); row.className = "fixture-card";
          const title = document.createElement("strong"); title.textContent = `${record.result_status} · ${record.home_team || "Home"} vs ${record.away_team || "Away"}`;
          const detail = document.createElement("small"); detail.textContent = `${record.competition || "Competition unavailable"} · ${record.model_name || "Model unavailable"} ${record.model_version || ""} · probability ${Number.isFinite(Number(record.probability)) ? `${(Number(record.probability) * 100).toFixed(2)}%` : "—"} · ${record.settlement_note}`;
          row.append(title, detail); list.append(row);
        }); panel.append(list);
      }
      content.replaceChildren(heading, panel);
    } catch { content.replaceChildren(heading, pagePanel("History unavailable", "The prediction history service could not be reached. No records are being fabricated.")); }
  }

  function formatPodDate(value) {
    const date = new Date(`${value}T12:00:00+01:00`);
    return new Intl.DateTimeFormat("en-NG", {
      weekday: "long", year: "numeric", month: "long", day: "numeric",
      timeZone: "Africa/Lagos",
    }).format(date);
  }

  function podStatusClass(status) {
    return status === "WON" ? "pod-result-won" :
      status === "LOST" ? "pod-result-lost" :
        status === "NO PICK" ? "pod-result-none" : "pod-result-pending";
  }

  function makePodRecord(record, compact = false) {
    const card = document.createElement("article");
    card.className = compact ? "pod-record pod-record-compact" : "page-panel pod-record";
    const top = document.createElement("div");
    top.className = "pod-record-top";
    const day = document.createElement("span");
    day.className = "eyebrow small-eyebrow";
    day.textContent = formatPodDate(record.pick_date);
    const result = document.createElement("span");
    result.className = `pod-result ${podStatusClass(record.result_status)}`;
    result.textContent = record.result_status;
    top.append(day, result);
    card.append(top);
    if (record.snapshot_status === "no_pick") {
      const title = document.createElement("h3");
      title.textContent = "NO PICK";
      const message = document.createElement("p");
      message.className = "panel-footnote";
      message.textContent = "No fixture met the daily selection standards. No pick was forced.";
      card.append(title, message);
    } else {
      const title = document.createElement("h3");
      title.textContent = `${record.home_team} vs ${record.away_team}`;
      const detail = document.createElement("p");
      detail.className = "panel-footnote";
      detail.textContent = `${record.competition || "Football"} · ${record.market} · ${record.selection_label}`;
      const probability = document.createElement("strong");
      probability.className = "pod-probability";
      probability.textContent = Number.isFinite(record.probability)
        ? `${(record.probability * 100).toFixed(1)}% model estimate` : "Probability unavailable";
      const kickoff = document.createElement("p");
      kickoff.className = "panel-footnote";
      kickoff.textContent = record.scheduled_at
        ? new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }).format(new Date(record.scheduled_at)) + " · Nigeria time"
        : "Kick-off unavailable";
      const disclaimer = document.createElement("p");
      disclaimer.className = "panel-footnote";
      disclaimer.textContent = "Experimental and uncalibrated · NO BET";
      card.append(title, detail, probability, kickoff, disclaimer);
      if (record.home_score !== null && record.home_score !== undefined &&
          record.away_score !== null && record.away_score !== undefined) {
        const score = document.createElement("p");
        score.className = "pod-score";
        score.textContent = `Final score: ${record.home_score} – ${record.away_score}`;
        card.append(score);
      }
    }
    return card;
  }

  async function fetchPodRecords() {
    const response = await fetch("/api/picks-of-the-day", { cache: "no-store" });
    if (!response.ok) throw new Error("Picks of the Day API unavailable");
    const payload = await response.json();
    return Array.isArray(payload.records) ? payload.records : [];
  }

  async function loadPicksOfTheDayHome() {
    const target = document.getElementById("pod-home-content");
    if (!target) return;
    try {
      const records = await fetchPodRecords();
      if (!records.length) {
        target.replaceChildren(pagePanel("Daily record not created yet", "The Picks of the Day snapshot will appear here after the daily selection workflow runs. No pick is being invented."));
        return;
      }
      target.replaceChildren(makePodRecord(records[0], true));
    } catch {
      target.replaceChildren(pagePanel("Daily record unavailable", "The Picks of the Day service could not be reached. No selection or result is being inferred."));
    }
  }

  async function loadPicksOfTheDayPage(content) {
    const target = content.querySelector("#pod-page-content");
    if (!target) return;
    target.replaceChildren(pagePanel("Loading archive", "Retrieving immutable daily snapshots and verified results…"));
    try {
      const records = await fetchPodRecords();
      if (!records.length) {
        target.replaceChildren(pagePanel("No daily snapshots yet", "The first record will appear after the scheduled daily workflow runs. If no fixture qualifies, the workflow will save NO PICK."));
        return;
      }
      const heading = pagePanel("Latest daily record", "The newest saved snapshot is shown first and cannot be replaced by later model updates.");
      heading.append(makePodRecord(records[0]));
      const archive = document.createElement("section");
      archive.className = "pod-archive";
      const title = document.createElement("h2");
      title.textContent = "Previous days";
      archive.append(title);
      records.slice(1).forEach(record => archive.append(makePodRecord(record)));
      target.replaceChildren(heading, archive);
    } catch {
      target.replaceChildren(pagePanel("Archive unavailable", "The daily pick archive could not be reached. Please refresh later."));
    }
  }

  async function loadAdmin(content) {
    const heading = pageHeading("PUBLIC SYSTEM STATUS", "System status", "Read-only provider health, data freshness, and service availability.");
    content.replaceChildren(heading, pagePanel("Loading operations", "Checking database and provider health…"));
    try {
      const response = await fetch("/api/system-health", { cache: "no-store" });
      const health = await response.json();
      const panel = pagePanel("System status", `Overall: ${health.overall_status || "UNAVAILABLE"} · Observed ${health.generated_at || "unknown"}. All operational writes remain in GitHub Actions.`);
      const refresh = document.createElement("button");
      refresh.className = "button button-quiet"; refresh.type = "button"; refresh.textContent = "↻ Refresh health";
      refresh.onclick = () => loadAdmin(content);
      panel.append(refresh);
      const list = document.createElement("div"); list.className = "sports-fixture-list";
      (health.indicators || []).forEach((indicator) => {
        const row = document.createElement("article"); row.className = "fixture-card";
        const title = document.createElement("strong"); title.textContent = `${indicator.label || indicator.key}: ${indicator.status || "UNAVAILABLE"}`;
        const detail = document.createElement("small"); detail.textContent = indicator.reason || "No diagnostic detail available.";
        row.append(title, detail); list.append(row);
      });
      const observed = document.createElement("p"); observed.className = "panel-footnote";
      const history = health.historical || {};
      const fixtureTotal = (health.fixtures || []).reduce((sum, row) => sum + Number(row.total || 0), 0);
      const predictionTotal = (health.predictions || []).reduce((sum, row) => sum + Number(row.total || 0), 0);
      observed.textContent = `Observed data: ${history.total || 0} historical matches across ${history.competitions || 0} competitions · ${fixtureTotal} fixtures · ${predictionTotal} prediction rows. No missing values are replaced with fake status.`;
      panel.append(list, observed);
      const godmodePanel = document.createElement("section");
      godmodePanel.className = "page-panel";
      godmodePanel.id = "godmode-status-panel";
      godmodePanel.innerHTML = '<div class="panel-heading"><div><div class="eyebrow small-eyebrow">GODMODE RESEARCH</div><h2>Independent research pipeline</h2></div></div><p class="fixture-message">Loading GODMODE status…</p>';
      try {
        const response = await fetch("/api/godmode/status", { cache: "no-store" });
        const godmode = await response.json();
        const counts = godmode.counts || {};
        const title = godmodePanel.querySelector("h2");
        const summary = document.createElement("p"); summary.className = "panel-copy";
        summary.textContent = `Models ${counts.models || 0} · forecasts ${counts.forecasts || 0} · evaluations ${counts.evaluations || 0} · autopsies ${counts.autopsies || 0} · decision reports ${counts.decisions || 0}.`;
        const safety = document.createElement("p"); safety.className = "panel-footnote";
        safety.textContent = `GODMODE is ${godmode.status || "UNAVAILABLE"}. Every decision remains ${godmode.safeguards?.decision || "NO BET"}, ${godmode.safeguards?.status || "draft"}, and uncalibrated. Publication and automatic approval are blocked.`;
        godmodePanel.replaceChildren(godmodePanel.firstElementChild, summary, safety);
        if (title) title.textContent = "Independent research pipeline";
      } catch { godmodePanel.innerHTML = "<div class=\"eyebrow small-eyebrow\">GODMODE RESEARCH</div><h2>Research status unavailable</h2><p class=\"panel-footnote\">The research status endpoint could not be reached. No publication state is inferred.</p>"; }
      content.replaceChildren(heading, panel, godmodePanel);
    } catch { content.replaceChildren(heading, pagePanel("Operations unavailable", "The health service could not be reached.")); }
  }

  async function renderMatchAnalysis(content) {
    const target = content.querySelector("#selected-match-analysis");
    if (!target) return;
    if (!selectedFixture) {
      target.innerHTML = emptyNotice(
        "NO MATCH SELECTED",
        "Match analysis uses verified inputs only.",
        "Choose a fixture from the Football or Basketball page. Since no calibrated prediction is currently available, the decision remains NO BET.",
      );
      return;
    }

    const fixture = selectedFixture;
    const panel = document.createElement("section");
    panel.className = "page-panel selected-match-panel";
    const competition = document.createElement("div");
    competition.className = "eyebrow small-eyebrow";
    competition.textContent = fixture.competition || (fixture.sport === "basketball" ? "Basketball" : "Football");
    const teams = document.createElement("h2");
    teams.className = "selected-match-teams";
    teams.textContent = `${fixture.home_team || "Home team"} vs ${fixture.away_team || "Away team"}`;
    const kickoff = document.createElement("time");
    kickoff.className = "selected-match-kickoff";
    kickoff.dateTime = fixture.scheduled_at;
    kickoff.textContent = new Intl.DateTimeFormat("en-NG", {
      weekday: "long", year: "numeric", month: "long", day: "numeric",
      hour: "numeric", minute: "2-digit", timeZone: TIME_ZONE, timeZoneName: "short",
    }).format(new Date(fixture.scheduled_at));

    const certainty = window.NeoBet.getCertainty({
      noBetReason: "No calibrated prediction is available for this fixture",
    });
    const decision = document.createElement("div");
    decision.className = "fixture-decision selected-match-decision";
    const badge = document.createElement("span");
    badge.className = "fixture-no-bet";
    badge.textContent = certainty.label;
    const reason = document.createElement("span");
    reason.className = "fixture-no-bet-reason";
    reason.textContent = certainty.reason;
    decision.append(badge, reason);

    const probability = document.createElement("p");
    probability.className = "selected-match-probability";
    probability.textContent = "Calibrated probability: unavailable — experimental output only";
    const back = document.createElement("button");
    back.className = "button button-quiet selected-match-back";
    back.type = "button";
    const fixturePage = fixture.sport === "basketball" ? "basketball" : "football";
    back.textContent = `Back to ${fixturePage} fixtures`;
    back.addEventListener("click", () => showPage(fixturePage));

    panel.append(competition, teams, kickoff, decision, probability, back);
    target.replaceChildren(panel);
    loadMatchContext(panel, fixture);
    if (fixture.sport === "football") loadExperimentalMatchForecast(panel, fixture, probability);
  }

  async function loadMatchContext(panel, fixture) {
    const section = document.createElement("section");
    section.className = "page-panel selected-match-context";
    section.append(Object.assign(document.createElement("h3"), { textContent: "Verified match context" }));
    const note = document.createElement("p"); note.className = "panel-copy"; note.textContent = "Loading source freshness, form, history, and model safeguards…"; section.append(note); panel.append(section);
    try {
      const response = await fetch(`/api/match-analysis?fixture_id=${encodeURIComponent(fixture.id)}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Unavailable");
      const result = await response.json();
      const history = result.form_and_history || {};
      note.textContent = `Source updated ${result.freshness?.source_updated_at || "unknown"} · ${result.freshness?.is_fresh ? "fresh" : "stale or unavailable"} · decision ${result.decision || "NO BET"}.`;
      const facts = document.createElement("p"); facts.className = "panel-footnote";
      facts.textContent = `Historical rows observed: ${(history.observed_rows || []).length} · head-to-head rows: ${(history.h2h_rows || []).length} · forecasts stored: ${(result.forecasts || []).length}. ${((result.no_bet_reasons || []).join(" "))}`;
      section.append(facts);
    } catch { note.textContent = "Verified match context is unavailable. The fixture remains NO BET and no missing history is inferred."; }
  }

  async function loadExperimentalMatchForecast(panel, fixture, probability) {
    const section = document.createElement("section");
    section.className = "page-panel shadow-disclosure selected-match-experiment";
    const heading = document.createElement("div");
    heading.className = "shadow-league-heading";
    const title = document.createElement("strong");
    title.textContent = "Experimental model forecast";
    const badge = document.createElement("span");
    badge.className = "fixture-no-bet shadow-no-bet";
    badge.textContent = "UNVERIFIED · NO BET";
    heading.append(title, badge);
    const detail = document.createElement("p");
    detail.textContent = "Loading the unverified football estimate…";
    section.append(heading, detail);
    panel.append(section);
    try {
      const fixtureDate = new Date(fixture.scheduled_at);
      const dayStart = new Date(fixtureDate);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(dayStart);
      dayEnd.setDate(dayEnd.getDate() + 1);
      const params = new URLSearchParams({ from: dayStart.toISOString(), to: dayEnd.toISOString() });
      const response = await fetch(`/api/shadow-lab?${params}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Experimental forecast unavailable");
      const result = await response.json();
      const match = (Array.isArray(result.leagues) ? result.leagues : [])
        .flatMap((league) => (Array.isArray(league.upcoming) ? league.upcoming : []).map((entry) => ({ ...entry, competition: league.competition })))
        .find((entry) => entry.fixture_id === fixture.id);
      if (!match) {
        detail.textContent = "No experimental estimate is available for this fixture. The decision remains NO BET.";
        return;
      }
      if (match.probabilities && ["home", "draw", "away"].includes(match.experimental_selection)) {
        const selection = match.experimental_selection === "home" ? match.home_team : match.experimental_selection === "away" ? match.away_team : "Draw";
        detail.textContent = `Model forecast: ${selection} · ${(match.probabilities[match.experimental_selection] * 100).toFixed(2)}%. Home ${ (match.probabilities.home * 100).toFixed(2)}% · Draw ${(match.probabilities.draw * 100).toFixed(2)}% · Away ${(match.probabilities.away * 100).toFixed(2)}%. This is unverified and not a betting recommendation.`;
        probability.textContent = "Experimental probability shown for information only; no calibrated prediction is approved.";
      } else detail.textContent = match.reason || "No eligible experimental estimate is available. The decision remains NO BET.";
    } catch {
      detail.textContent = "Experimental estimate could not be loaded. The decision remains NO BET.";
    }
  }

  let toastTimer;
  function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("visible"), 3200);
  }
})();
