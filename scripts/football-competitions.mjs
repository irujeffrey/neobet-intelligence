const PROVIDER_ID = "openfootball";
const BASE_URL = "https://raw.githubusercontent.com/openfootball/football.json/master";
const TREE_URL = "https://api.github.com/repos/openfootball/football.json/git/trees/master?recursive=1";

// Names are kept here because the OpenFootball repository uses short file names
// rather than a competition metadata endpoint. Unknown discovered leagues still
// get a stable, human-readable name and can be trained without a code change.
const KNOWN_NAMES = {
  "at.1": "Austrian Bundesliga", "be.1": "Belgian First Division A", "br.1": "Campeonato Brasileiro Série A",
  "ch.1": "Swiss Super League", "cl.1": "Primera División de Chile", "co.1": "Categoría Primera A",
  "cz.1": "Czech First League", "de.1": "Bundesliga", "dk.1": "Danish Superliga",
  "en.1": "Premier League", "en.2": "Championship", "es.1": "La Liga", "fi.1": "Veikkausliiga",
  "fr.1": "Ligue 1", "gr.1": "Super League Greece", "ie.1": "League of Ireland Premier Division",
  "it.1": "Serie A", "jp.1": "J1 League", "mx.1": "Liga MX", "nl.1": "Eredivisie",
  "no.1": "Eliteserien", "pl.1": "Ekstraklasa", "pt.1": "Primeira Liga", "ro.1": "Liga I",
  "ru.1": "Russian Premier League", "se.1": "Allsvenskan", "tr.1": "Süper Lig", "ua.1": "Ukrainian Premier League",
  "us.1": "Major League Soccer", "uy.1": "Primera División de Uruguay", "za.1": "South African Premier Division",
};

const CALENDAR_YEAR_CODES = new Set(["br.1", "cl.1", "co.1", "fi.1", "ie.1", "jp.1", "kr.1", "mx.1", "no.1", "se.1", "us.1", "uy.1"]);
const FALLBACK_CODES = ["be.1", "br.1", "de.1", "en.1", "en.2", "es.1", "fr.1", "it.1", "nl.1", "pt.1", "tr.1", "us.1"];

function competitionName(code) {
  return KNOWN_NAMES[code] || code.split(".").map((part, index) => index ? `Division ${part}` : part.toUpperCase()).join(" ");
}

export function seasonKeys(competition, firstYear, lastYear) {
  return Array.from({ length: lastYear - firstYear + 1 }, (_, index) => firstYear + index)
    .map((year) => competition.calendarYear ? String(year) : `${year}-${String(year + 1).slice(-2)}`);
}

export function competitionCodesFromTree(tree) {
  return [...new Set((tree || [])
    .map((entry) => String(entry.path || "").match(/(?:^|\/)\d{4}(?:-\d{2})?\/([a-z]{2}\.\d+)\.json$/i)?.[1]?.toLowerCase())
    .filter((code) => Boolean(code && (/^\w{2}\.1$/.test(code) || code === "en.2"))))].sort();
}

export async function discoverCompetitions() {
  try {
    const response = await fetch(TREE_URL, { headers: { accept: "application/vnd.github+json", "user-agent": "NeoBet-history-importer" }, signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const tree = await response.json();
    const codes = competitionCodesFromTree(tree.tree);
    if (codes.length) return codes.map((code) => ({ code, name: competitionName(code), calendarYear: CALENDAR_YEAR_CODES.has(code) }));
    throw new Error("no league files found in repository tree");
  } catch (error) {
    const fallback = FALLBACK_CODES.map((code) => ({ code, name: competitionName(code), calendarYear: CALENDAR_YEAR_CODES.has(code) }));
    console.warn(`OpenFootball competition discovery unavailable (${error.message}); using ${fallback.length} configured league fallbacks.`);
    return fallback;
  }
}

export { BASE_URL, FALLBACK_CODES, PROVIDER_ID };
