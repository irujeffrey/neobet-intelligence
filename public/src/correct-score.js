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
      <div class="correct-score-intro"><div><div class="eyebrow"><span class="eyebrow-line"></span> FOOTBALL SCORE ESTIMATES</div><h1>Correct Score<span class="title-period">.</span></h1><p class="subhead">See the scores our system considers most possible for each match.</p><p class="correct-score-note">These are experimental estimates, not promises. Football is unpredictable. This feature is for information only — <strong>NO BET</strong>.</p></div><span class="page-status">EXPERIMENTAL · NO BET</span></div>
      <section class="page-panel"><div class="panel-heading"><div><div class="eyebrow small-eyebrow">MATCHES COMING UP</div><h2>What could the final score be?</h2></div><div class="correct-score-toolbar"><select id="correct-score-competition" aria-label="Filter competition"><option value="all">All competitions</option>${competitions.map((name) => `<option value="${esc(name)}" ${name === selectedCompetition ? "selected" : ""}>${esc(name)}</option>`).join("")}</select><button class="button button-quiet" type="button" id="correct-score-refresh">↻ Refresh</button></div></div><div class="correct-score-list" aria-live="polite">${rows.length ? rows.map(card).join("") : '<div class="correct-score-empty">There are no reliable score estimates to show right now. We will show matches when enough trustworthy information is available. We will not make up a score.</div>'}</div></section>
      <section class="page-panel"><div class="eyebrow small-eyebrow">OUR TRACK RECORD</div><h2>How often have our score suggestions been right?</h2>${performance?.models?.length ? performance.models.map((model) => `<div class="correct-score-performance-grid"><div><strong>${Number(model.settled_matches || 0)}</strong><span>Matches with verified final scores</span></div><div><strong>${(Number(model.top1_rate || 0) * 100).toFixed(1)}%</strong><span>Exact first suggestion was right</span></div><div><strong>${(Number(model.top3_coverage || 0) * 100).toFixed(1)}%</strong><span>Actual score appeared in our first 3</span></div><div><strong>${(Number(model.top5_coverage || 0) * 100).toFixed(1)}%</strong><span>Actual score appeared in our first 5</span></div></div>`).join("") : '<p class="correct-score-note">We have not yet recorded completed matches for this live track record. We will publish results only after matches finish and their scores are verified.</p>'}<p class="correct-score-foot">Only estimates saved before kick-off are counted. Postponed, abandoned or unverified matches are left out. Past results do not guarantee future results.</p></section>
      <section class="page-panel correct-score-help"><div class="eyebrow small-eyebrow">HOW TO READ THIS PAGE</div><h2>What do the percentages mean?</h2><p>A percentage is the system’s estimated chance of that exact score happening. For example, <strong>20%</strong> means roughly a 1-in-5 estimated chance — not a promise and not a measure of certainty.</p><p><strong>Most likely score:</strong> the single score with the highest estimate.</p><p><strong>Other possible scores:</strong> the next four scores, ranked from higher to lower estimated chance.</p><p><strong>Why these scores?</strong> Estimates are based on the teams’ available past match results and scoring patterns. The system only shows an estimate when the available information meets its minimum quality checks.</p></section>
    </div>`;
    const filter = content.querySelector("#correct-score-competition");
    if (filter) filter.addEventListener("change", () => { selectedCompetition = filter.value; render(); });
    const refresh = content.querySelector("#correct-score-refresh");
    if (refresh) refresh.addEventListener("click", () => { loaded = false; load(); });
  }

  function card(row) {
    let scores = [];
    try { scores = JSON.parse(row.top_scorelines_json || "[]"); } catch { scores = []; }
    const valid = scores.slice(0, 5).filter((item) => Number.isFinite(Number(item.home)) && Number.isFinite(Number(item.away)) && Number.isFinite(Number(item.probability)));
    const first = valid[0];
    const otherScores = valid.slice(1).map((item, index) => `<div class="correct-score-line"><span class="correct-score-rank">Option ${index + 2}</span><span class="correct-score-value">${Number(item.home)}–${Number(item.away)}</span><span class="correct-score-prob">${pct(item.probability)} estimated chance</span></div>`).join("");
    const date = row.scheduled_at ? new Date(row.scheduled_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "Kick-off time unavailable";
    const firstScore = first ? `<div class="correct-score-featured"><div><span class="correct-score-featured-label">MOST LIKELY SCORE</span><strong>${Number(first.home)} – ${Number(first.away)}</strong></div><span class="correct-score-featured-prob">${pct(first.probability)}<small>estimated chance</small></span></div>` : '<div class="correct-score-empty">No score estimates are available for this match.</div>';
    return `<article class="correct-score-card"><div class="correct-score-match"><div><div class="correct-score-teams">${esc(row.home_team)} <span class="muted">vs</span> ${esc(row.away_team)}</div><div class="correct-score-meta">${esc(row.competition || "Competition unavailable")} · ${esc(date)}</div></div><span class="correct-score-badge">NO BET · INFORMATION ONLY</span></div>${firstScore}${otherScores ? `<div class="correct-score-other-title">Other possible scores</div><div class="correct-score-lines">${otherScores}</div>` : ""}<p class="correct-score-foot">These are estimates based on available past results. The actual score may be different.</p></article>`;
  }

  async function load() {
    const content = document.getElementById("page-content");
    if (!content) return;
    content.innerHTML = '<section class="page-panel"><p class="fixture-message">Loading score estimates…</p></section>';
    try {
      const [response, performanceResponse] = await Promise.all([
        fetch("/api/correct-score?limit=200", { cache: "no-store" }),
        fetch("/api/correct-score/performance", { cache: "no-store" }),
      ]);
      if (!response.ok) throw new Error("Score estimates are temporarily unavailable.");
      const payload = await response.json();
      allRows = Array.isArray(payload.forecasts) ? payload.forecasts : [];
      performance = performanceResponse.ok ? await performanceResponse.json() : null;
      loaded = true;
      render();
    } catch (error) {
      content.innerHTML = `<section class="page-panel"><h2>Correct Score Lab</h2><div class="correct-score-empty">${esc(error.message)} Please try again later. We will not display made-up fixtures or scores.</div><button class="button button-quiet" id="correct-score-retry" type="button">↻ Try again</button></section>`;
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
  window.addEventListener("hashchange", () => { if (location.hash === "#correct-score") openPage(false); });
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