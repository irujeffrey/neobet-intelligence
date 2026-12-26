(function () {
  "use strict";
  const PAGE = "correct-score";
  const title = "Correct Score Lab";
  let loaded = false;
  let allRows = [];
  let performance = null;
  let selectedCompetition = "all";
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
  const pct = (value) => `${(Number(value) * 100).toFixed(1)}%`;
  const nav = () => document.querySelector('.nav-link[data-page="correct-score"]');

  function render() {
    const content = document.getElementById("page-content");
    if (!content) return;
    const competitions = [...new Set(allRows.map((row) => row.competition).filter(Boolean))].sort();
    const rows = allRows.filter((row) => selectedCompetition === "all" || row.competition === selectedCompetition);
    content.innerHTML = `<div class="correct-score-shell">
      <div class="correct-score-intro"><div><div class="eyebrow"><span class="eyebrow-line"></span> INDEPENDENT FOOTBALL MODEL</div><h1>Correct Score<span class="title-period">.</span></h1><p class="subhead">Probability-ranked exact scorelines from historical goal patterns.</p><p class="correct-score-note">Experimental research only. Every forecast is uncalibrated and marked NO BET. Probabilities describe uncertainty; no exact score is guaranteed.</p></div><span class="page-status">DIXON–COLES · V1.0.0</span></div>
      <section class="page-panel"><div class="panel-heading"><div><div class="eyebrow small-eyebrow">UPCOMING FIXTURES</div><h2>Top five scorelines</h2></div><div class="correct-score-toolbar"><select id="correct-score-competition" aria-label="Filter competition"><option value="all">All competitions</option>${competitions.map((name) => `<option value="${esc(name)}" ${name === selectedCompetition ? "selected" : ""}>${esc(name)}</option>`).join("")}</select><button class="button button-quiet" type="button" id="correct-score-refresh">↻ Refresh</button></div></div><div class="correct-score-list" aria-live="polite">${rows.length ? rows.map(card).join("") : '<div class="correct-score-empty">No eligible correct-score forecasts are currently available. The model will not invent fixtures or substitute unsupported statistics. Check again after the next successful history and fixture run.</div>'}</div></section>
      <section class="page-panel"><div class="panel-heading"><div><div class="eyebrow small-eyebrow">PROSPECTIVE TRACK RECORD</div><h2>Real-world results</h2></div><span class="page-status">SETTLED ONLY</span></div>${performance?.models?.length ? performance.models.map((model) => `<div class="correct-score-performance-grid"><div><strong>${Number(model.settled_matches || 0)}</strong><span>Settled matches</span></div><div><strong>${(Number(model.top1_rate || 0) * 100).toFixed(1)}%</strong><span>Top-1 exact score</span></div><div><strong>${(Number(model.top3_coverage || 0) * 100).toFixed(1)}%</strong><span>Top-3 coverage</span></div><div><strong>${(Number(model.top5_coverage || 0) * 100).toFixed(1)}%</strong><span>Top-5 coverage</span></div></div>`).join("") : '<p class="correct-score-note">No settled prospective results have been recorded yet. This is expected until a forecasted fixture finishes and a complete final score is verified.</p>'}<p class="correct-score-foot">Only forecasts recorded before kickoff are counted. Postponed, abandoned, incomplete and unverified fixtures are excluded. Historical holdout metrics are reported separately.</p></section>
      <section class="page-panel"><div class="eyebrow small-eyebrow">MODEL METHOD</div><h2>How probabilities are estimated</h2><p class="correct-score-note">Competition-specific historical results, recency weighting, venue-aware attack and defence rates, shrinkage for limited samples, Poisson goal probabilities and a Dixon–Coles adjustment for low-scoring results. Only matches strictly before the fixture date are used.</p><p class="correct-score-foot">Model quality is evaluated chronologically. Historical test results are not proof of future accuracy.</p></section>
    </div>`;
    const filter = content.querySelector("#correct-score-competition");
    if (filter) filter.addEventListener("change", () => { selectedCompetition = filter.value; render(); });
    const refresh = content.querySelector("#correct-score-refresh");
    if (refresh) refresh.addEventListener("click", () => { loaded = false; load(); });
  }

  function card(row) {
    let scores = [];
    try { scores = JSON.parse(row.top_scorelines_json || "[]"); } catch { scores = []; }
    const lines = scores.slice(0, 5).map((item) => `<div class="correct-score-line"><span class="correct-score-value">${Number(item.home)}–${Number(item.away)}</span><span class="correct-score-prob">${pct(item.probability)}</span></div>`).join("");
    const date = row.scheduled_at ? new Date(row.scheduled_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "Kickoff time unavailable";
    return `<article class="correct-score-card"><div class="correct-score-match"><div><div class="correct-score-teams">${esc(row.home_team)} <span class="muted">vs</span> ${esc(row.away_team)}</div><div class="correct-score-meta">${esc(row.competition || "Competition unavailable")} · ${esc(date)}</div></div><span class="correct-score-badge">EXPERIMENTAL · NO BET</span></div><div class="correct-score-lines">${lines || '<div class="correct-score-empty">No score distribution stored.</div>'}</div><div class="correct-score-foot"><span>Expected goals: ${Number(row.expected_home_goals).toFixed(2)} – ${Number(row.expected_away_goals).toFixed(2)}</span><span>Prior matches: ${Number(row.training_rows || 0)} · Model v1.0.0</span></div></article>`;
  }

  async function load() {
    const content = document.getElementById("page-content");
    if (!content) return;
    content.innerHTML = '<section class="page-panel"><p class="fixture-message">Loading Correct Score Lab forecasts…</p></section>';
    try {
      const [response, performanceResponse] = await Promise.all([
        fetch("/api/correct-score?limit=200", { cache: "no-store" }),
        fetch("/api/correct-score/performance", { cache: "no-store" }),
      ]);
      if (!response.ok) throw new Error("Correct Score forecasts are not available yet.");
      const payload = await response.json();
      allRows = Array.isArray(payload.forecasts) ? payload.forecasts : [];
      performance = performanceResponse.ok ? await performanceResponse.json() : null;
      loaded = true;
      render();
    } catch (error) {
      content.innerHTML = `<section class="page-panel"><h2>Correct Score Lab</h2><div class="correct-score-empty">${esc(error.message)} Forecasts remain unavailable until the dedicated database migration and scheduled model run have completed.</div><button class="button button-quiet" id="correct-score-retry" type="button">↻ Retry</button></section>`;
      content.querySelector("#correct-score-retry")?.addEventListener("click", () => { loaded = false; load(); });
    }
  }

  function openPage(updateHash = true) {
    const content = document.getElementById("page-content");
    if (!content) return;
    document.getElementById("current-crumb").textContent = title;
    document.querySelectorAll(".nav-link").forEach((link) => link.classList.toggle("active", link.dataset.page === PAGE));
    if (updateHash) history.replaceState(null, "", "#correct-score");
    if (!loaded) load(); else render();
    document.querySelector(".sidebar")?.classList.remove("menu-open");
  }

  document.addEventListener("click", (event) => {
    const link = event.target.closest('.nav-link[data-page="correct-score"]');
    if (!link) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    openPage();
  }, true);

  window.addEventListener("hashchange", () => {
    if (location.hash === "#correct-score") openPage(false);
  });
  document.addEventListener("DOMContentLoaded", () => {
    const sidebar = document.querySelector(".nav-list");
    if (!sidebar || nav()) return;
    const anchor = document.createElement("a");
    anchor.className = "nav-link";
    anchor.href = "#correct-score";
    anchor.dataset.page = PAGE;
    anchor.innerHTML = '<span class="nav-icon">◎</span>Correct Score';
    const picks = sidebar.querySelector('[data-page="picks-of-the-day"]');
    if (picks) picks.after(anchor); else sidebar.append(anchor);
    if (location.hash === "#correct-score") openPage(false);
  });
})();
