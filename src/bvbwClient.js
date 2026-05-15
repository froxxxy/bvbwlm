const cheerio = require("cheerio");

const { DEFAULT_SEASON, DISCIPLINES } = require("./config");

const BASE_URL = "https://billard-bvbw.de/";
const OVERVIEW_PATH = "sb_einzelergebnisse.php";
const LIVE_CACHE_TTL_MS = Number(process.env.LIVE_CACHE_TTL_MS ?? 25_000);

const liveCache = new Map();
const tournamentCache = new Map();

function normalizeWhitespace(value) {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function getDisciplineConfig(disciplineKey) {
  const discipline = DISCIPLINES[disciplineKey];
  if (!discipline) {
    throw new Error(`Unbekannte Disziplin: ${disciplineKey}`);
  }

  return discipline;
}

function buildOverviewUrl({ season, disciplineId }) {
  const url = new URL(OVERVIEW_PATH, BASE_URL);
  url.searchParams.set("f", "999");
  url.searchParams.set("s", season);
  url.searchParams.set("d", disciplineId);
  url.searchParams.set("eps", "100000");
  return url.toString();
}

function extractTournamentIdFromLink(urlString) {
  const url = new URL(urlString);
  const pValue = url.searchParams.get("p") ?? "";
  const match = pValue.match(/-(\d+)-{3,}/);
  return match?.[1] ?? "unknown";
}

function deriveClassLabel(title, discipline) {
  const cleaned = normalizeWhitespace(title).replace(discipline.titlePrefixPattern, "").trim();
  return cleaned || normalizeWhitespace(title);
}

async function fetchHtml(url) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15_000);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "user-agent": "bvbw-live-scoring-dashboard/1.0 (+codespaces)",
      },
    });

    if (!response.ok) {
      throw new Error(`Request fehlgeschlagen (${response.status}) für ${url}`);
    }

    return response.text();
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchTournaments({ disciplineKey, season = DEFAULT_SEASON }) {
  const cacheKey = `${disciplineKey}::${season}`;
  const now = Date.now();
  const cached = tournamentCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  const discipline = getDisciplineConfig(disciplineKey);
  const html = await fetchHtml(
    buildOverviewUrl({ season, disciplineId: discipline.disciplineId }),
  );
  const $ = cheerio.load(html);

  const tournaments = [];
  const seen = new Set();

  $("a.cc_bluelink[href*='sb_einzelergebnisse.php?p=']").each((_, element) => {
    const anchor = $(element);
    const title = normalizeWhitespace(anchor.text());
    if (!discipline.tournamentNamePattern.test(title)) {
      return;
    }

    const href = anchor.attr("href");
    if (!href) {
      return;
    }

    const url = new URL(href, BASE_URL).toString();
    if (seen.has(url)) {
      return;
    }
    seen.add(url);

    const row = anchor.closest("tr");
    const cells = row.find("td");
    const rowIndex = normalizeWhitespace(cells.eq(0).text());
    const date = normalizeWhitespace(cells.eq(1).text());

    const venueCell = anchor.parent().clone();
    venueCell.find("a").remove();
    const venue = normalizeWhitespace(venueCell.text());

    tournaments.push({
      id: extractTournamentIdFromLink(url),
      rowIndex,
      date,
      title,
      classLabel: deriveClassLabel(title, discipline),
      venue,
      url,
    });
  });

  tournamentCache.set(cacheKey, {
    expiresAt: now + LIVE_CACHE_TTL_MS,
    data: tournaments,
  });

  return tournaments;
}

function parseRunningMatches(html, tournament) {
  const $ = cheerio.load(html);
  const liveHeader = $("th")
    .filter((_, node) => normalizeWhitespace($(node).text()).toUpperCase() === "LIVE-SCORING")
    .first();

  if (!liveHeader.length) {
    return [];
  }

  const liveTable = liveHeader.closest("table");
  const matches = [];

  liveTable.find("tr").each((_, row) => {
    const cells = $(row).find("td");
    if (cells.length < 7) {
      return;
    }

    const statusCell = cells.eq(6);
    const image = statusCell.find("img");
    const iconTitle = normalizeWhitespace(image.attr("title"));
    const iconSrc = normalizeWhitespace(image.attr("src"));
    const isRunning = /l(ä|ae)uft/i.test(iconTitle) || /gelb\.gif/i.test(iconSrc);

    if (!isRunning) {
      return;
    }

    const score = normalizeWhitespace(cells.eq(3).text()).replace(/\s+/g, "");
    matches.push({
      tournamentId: tournament.id,
      tournamentTitle: tournament.title,
      classLabel: tournament.classLabel,
      matchNumber: normalizeWhitespace(cells.eq(0).text()),
      tableNumber: normalizeWhitespace(cells.eq(1).text()),
      playerA: normalizeWhitespace(cells.eq(2).text()),
      score,
      playerB: normalizeWhitespace(cells.eq(4).text()),
      startTime: normalizeWhitespace(cells.eq(5).text()),
      status: iconTitle || "Live",
      tournamentDate: tournament.date,
      venue: tournament.venue,
      tournamentUrl: tournament.url,
    });
  });

  return matches;
}

async function fetchLiveMatches({ disciplineKey, season = DEFAULT_SEASON }) {
  const cacheKey = `${disciplineKey}::${season}`;
  const now = Date.now();
  const cached = liveCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return {
      ...cached.data,
      cached: true,
    };
  }

  const tournaments = await fetchTournaments({ disciplineKey, season });
  const settled = await Promise.allSettled(
    tournaments.map(async (tournament) => {
      const html = await fetchHtml(tournament.url);
      return parseRunningMatches(html, tournament);
    }),
  );

  const runningMatches = [];
  const errors = [];

  settled.forEach((result, index) => {
    if (result.status === "fulfilled") {
      runningMatches.push(...result.value);
      return;
    }

    errors.push({
      tournamentId: tournaments[index]?.id ?? "unknown",
      reason: result.reason instanceof Error ? result.reason.message : String(result.reason),
    });
  });

  const payload = {
    disciplineKey,
    season,
    tournaments,
    runningMatches: runningMatches.sort((left, right) =>
      `${left.classLabel}-${left.matchNumber}`.localeCompare(`${right.classLabel}-${right.matchNumber}`),
    ),
    errors,
    fetchedAt: new Date().toISOString(),
    cached: false,
  };

  liveCache.set(cacheKey, {
    expiresAt: now + LIVE_CACHE_TTL_MS,
    data: payload,
  });

  return payload;
}

module.exports = {
  fetchLiveMatches,
  fetchTournaments,
  getDisciplineConfig,
};
