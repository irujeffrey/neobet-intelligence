import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { BASE_URL, PROVIDER_ID, discoverCompetitions, seasonKeys } from "./football-competitions.mjs";
const FIRST_YEAR = 2010;
const IMPORT_MODE = process.env.IMPORT_MODE === "full" ? "full" : "incremental";
const currentYear = new Date().getUTCFullYear();
// Keep the source-season window current; a fixed year silently stops importing
// newly published seasons after the calendar rolls over.
const LAST_YEAR = currentYear;
const firstImportYear = IMPORT_MODE === "full" ? FIRST_YEAR : currentYear - 1;
const lastImportYear = IMPORT_MODE === "full" ? LAST_YEAR : currentYear;

function sql(value) {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") return String(value);
  return `'${String(value).replaceAll("'", "''")}'`;
}

function stableId(competitionCode, matchDate, homeTeam, awayTeam) {
  const key = [PROVIDER_ID, competitionCode, matchDate, homeTeam, awayTeam].join("|").toLowerCase();
  return `${PROVIDER_ID}:history:${createHash("sha256").update(key).digest("hex")}`;
}

function isRegularLeagueMatch(match) {
  const stage = typeof match.stage === "string" ? match.stage.toLowerCase() : "";
  const round = typeof match.round === "string" ? match.round.toLowerCase() : "";
  if (stage && !stage.includes("regular")) return false;
  if (/play[ -]?offs?|finals?|semi[ -]?finals?|quarter[ -]?finals?/.test(round)) return false;
  return true;
}

async function fetchSeason(competition, season) {
  const sourceUrl = `${BASE_URL}/${season}/${competition.code}.json`;
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(sourceUrl, { signal: AbortSignal.timeout(20000) });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (!Array.isArray(data.matches)) throw new Error("Dataset has no matches array");
      return { sourceUrl, matches: data.matches };
    } catch (error) {
      lastError = error;
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
    }
  }
  throw new Error(`${season} could not be downloaded after 3 attempts: ${lastError?.message || "unknown error"}`);
}

async function main() {
  const COMPETITIONS = await discoverCompetitions();
  const rows = [];
  const seasonCounts = [];
  const excludedIds = new Set();
  const skippedCompetitions = [];
  const todayUtc = new Date().toISOString().slice(0, 10);
  for (const competition of COMPETITIONS) {
    for (const season of seasonKeys(competition, firstImportYear, lastImportYear)) {
      const dataset = await fetchSeason(competition, season);
      let completed = 0;
      if (dataset) {
        for (const match of dataset.matches) {
          const matchDate = typeof match.date === "string" ? match.date.slice(0, 10) : "";
          // OpenFootball uses bare score arrays for some completed matches,
          // including confirmed 0-0 results; other results use score.ft.
          const score = Array.isArray(match.score) ? match.score : match.score?.ft;
          const homeTeam = typeof match.team1 === "string" ? match.team1.trim() : "";
          const awayTeam = typeof match.team2 === "string" ? match.team2.trim() : "";
          if (!/^\d{4}-\d{2}-\d{2}$/.test(matchDate)) continue;
          if (matchDate >= todayUtc) continue;
          // Remove play-off rows from earlier imports so completed league
          // seasons can be checked as regular double round-robin schedules.
          if (!isRegularLeagueMatch(match)) {
            if (homeTeam && awayTeam) excludedIds.add(stableId(competition.code, matchDate, homeTeam, awayTeam));
            continue;
          }
          if (!Array.isArray(score) || score.length !== 2 || !score.every(Number.isInteger)) continue;
          if (score[0] < 0 || score[1] < 0 || !homeTeam || !awayTeam || homeTeam === awayTeam) continue;
          rows.push({
            id: stableId(competition.code, matchDate, homeTeam, awayTeam), provider_id: PROVIDER_ID,
            competition_code: competition.code, competition_name: competition.name,
            season, match_date: matchDate, home_team: homeTeam, away_team: awayTeam,
            home_goals: score[0], away_goals: score[1], source_url: dataset.sourceUrl,
          });
          completed += 1;
        }
      }
      seasonCounts.push({ competition_code: competition.code, competition: competition.name, season, completed_matches: completed, source_found: Boolean(dataset) });
      if (dataset) console.log(`${competition.name} ${season}: ${completed} completed results prepared`);
    }
  }

  const importedCompetitions = [];
  for (const competition of COMPETITIONS) {
    const seasonsWithResults = seasonCounts.filter((item) => item.competition_code === competition.code && item.completed_matches > 0).length;
    const minimumSeasons = IMPORT_MODE === "full" ? 3 : 2;
    if (seasonsWithResults < minimumSeasons) {
      skippedCompetitions.push({ ...competition, reason: `Only ${seasonsWithResults} seasons with results; at least ${minimumSeasons} are required for ${IMPORT_MODE} imports.` });
      continue;
    }
    importedCompetitions.push(competition);
  }
  const minimumRows = IMPORT_MODE === "full" ? 5000 : 3000;
  if (rows.length < minimumRows || importedCompetitions.length < 6) {
    throw new Error(`Only ${rows.length} completed football results were prepared across ${importedCompetitions.length} eligible competitions; expected at least ${minimumRows} results across 6 eligible competitions for ${IMPORT_MODE} mode.`);
  }

  const columns = [
    "id", "provider_id", "competition_code", "competition_name", "season",
    "match_date", "home_team", "away_team", "home_goals", "away_goals", "source_url",
  ];
  const statements = [];
  const idsToDelete = [...excludedIds];
  for (let offset = 0; offset < idsToDelete.length; offset += 200) {
    const batch = idsToDelete.slice(offset, offset + 200).map(sql).join(",");
    statements.push(`DELETE FROM historical_match_results WHERE provider_id = '${PROVIDER_ID}' AND id IN (${batch});`);
  }
  for (let offset = 0; offset < rows.length; offset += 25) {
    const batch = rows.slice(offset, offset + 25);
    const values = batch.map((row) => `(${columns.map((column) => sql(row[column])).join(",")})`).join(",\n");
    statements.push(
      `INSERT OR IGNORE INTO historical_match_results (${columns.join(",")}) VALUES\n${values};`,
    );
  }

  const runnerTemp = process.env.RUNNER_TEMP || process.cwd();
  const sqlPath = path.join(runnerTemp, "neobet-football-history.sql");
  const resultPath = path.join(runnerTemp, "neobet-football-history-result.json");
  fs.writeFileSync(sqlPath, `${statements.join("\n\n")}\n`, { encoding: "utf8", mode: 0o600 });
  fs.writeFileSync(resultPath, JSON.stringify({
    provider: PROVIDER_ID, import_mode: IMPORT_MODE, competitions: COMPETITIONS, imported_competitions: importedCompetitions,
    skipped_competitions: skippedCompetitions, total_completed_matches: rows.length,
    excluded_non_regular_matches: excludedIds.size, seasons: seasonCounts,
  }), { encoding: "utf8", mode: 0o600 });
  console.log(`Prepared ${rows.length} completed football results across ${COMPETITIONS.length} competitions and ${seasonCounts.length} season sources.`);
}

await main();
