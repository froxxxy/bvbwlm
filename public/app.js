const disciplineSelect = document.querySelector("#disciplineSelect");
const refreshButton = document.querySelector("#refreshButton");
const stats = document.querySelector("#stats");
const lastUpdate = document.querySelector("#lastUpdate");
const cacheInfo = document.querySelector("#cacheInfo");
const matchesContainer = document.querySelector("#matches");
const errorBox = document.querySelector("#errorBox");

const REFRESH_MS = 20_000;

const state = {
  activeDiscipline: null,
  disciplines: [],
  season: null,
};

function formatTimestamp(isoString) {
  return new Date(isoString).toLocaleTimeString("de-DE", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function setError(message = "") {
  if (!message) {
    errorBox.textContent = "";
    errorBox.classList.add("hidden");
    return;
  }

  errorBox.textContent = message;
  errorBox.classList.remove("hidden");
}

function clearNode(node) {
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

function createMatchCard(match) {
  const card = document.createElement("article");
  card.className = "match-card";

  const header = document.createElement("header");
  header.className = "match-head";

  const classLabel = document.createElement("span");
  classLabel.className = "match-class";
  classLabel.textContent = match.classLabel;

  const statusLabel = document.createElement("span");
  statusLabel.className = "match-status";
  statusLabel.textContent = "LIVE";

  header.append(classLabel, statusLabel);

  const title = document.createElement("p");
  title.className = "match-title";
  title.textContent = match.tournamentTitle;

  const scoreline = document.createElement("div");
  scoreline.className = "scoreline";

  const left = document.createElement("div");
  left.className = "left";
  left.textContent = match.playerA;

  const score = document.createElement("div");
  score.className = "score";
  score.textContent = match.score || "-:-";

  const right = document.createElement("div");
  right.className = "right";
  right.textContent = match.playerB;

  scoreline.append(left, score, right);

  const meta = document.createElement("div");
  meta.className = "meta";
  meta.textContent = `Partie ${match.matchNumber} | Tisch ${match.tableNumber} | Start ${match.startTime}`;

  const venue = document.createElement("div");
  venue.className = "meta";
  venue.textContent = match.venue;

  const link = document.createElement("a");
  link.href = match.tournamentUrl;
  link.target = "_blank";
  link.rel = "noreferrer noopener";
  link.className = "meta";
  link.textContent = "Zum Turnier";

  card.append(header, title, scoreline, meta, venue, link);
  return card;
}

function renderMatches(matches) {
  clearNode(matchesContainer);
  if (!matches.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent =
      "Aktuell keine laufenden Partien in dieser Disziplin gefunden. Die Übersicht aktualisiert sich automatisch.";
    matchesContainer.appendChild(empty);
    return;
  }

  matches.forEach((match) => matchesContainer.appendChild(createMatchCard(match)));
}

async function loadConfig() {
  const response = await fetch("/api/config");
  if (!response.ok) {
    throw new Error(`Konfiguration konnte nicht geladen werden (${response.status})`);
  }

  const config = await response.json();
  state.disciplines = config.disciplines;
  state.activeDiscipline = config.activeDiscipline;
  state.season = config.season;

  clearNode(disciplineSelect);
  state.disciplines.forEach((discipline) => {
    const option = document.createElement("option");
    option.value = discipline.key;
    option.textContent = discipline.label;
    option.selected = discipline.key === state.activeDiscipline;
    disciplineSelect.appendChild(option);
  });
}

async function loadLiveData() {
  const discipline = disciplineSelect.value || state.activeDiscipline;
  setError("");
  stats.textContent = "Aktualisiere Live-Daten...";

  const response = await fetch(`/api/live?discipline=${encodeURIComponent(discipline)}`);
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error ?? "Fehler beim Laden der Live-Daten");
  }

  const runningCount = payload.runningMatches.length;
  const tournamentCount = payload.tournaments.length;
  stats.textContent =
    `${payload.disciplineLabel} | Saison ${payload.season} | ${runningCount} laufende Partie(n) in ${tournamentCount} Turnieren`;

  lastUpdate.textContent = `Zuletzt aktualisiert: ${formatTimestamp(payload.fetchedAt)}`;
  cacheInfo.textContent = payload.cached ? "Cache: an" : "Cache: aus";
  renderMatches(payload.runningMatches);

  if (payload.errors.length) {
    setError(
      `Einige Turniere konnten nicht geladen werden (${payload.errors.length}). Die übrigen Ergebnisse sind sichtbar.`,
    );
  }
}

async function refresh() {
  try {
    await loadLiveData();
  } catch (error) {
    setError(error instanceof Error ? error.message : String(error));
    stats.textContent = "Live-Daten konnten nicht geladen werden.";
  }
}

disciplineSelect.addEventListener("change", refresh);
refreshButton.addEventListener("click", refresh);

(async () => {
  try {
    await loadConfig();
    await refresh();
    setInterval(refresh, REFRESH_MS);
  } catch (error) {
    setError(error instanceof Error ? error.message : String(error));
    stats.textContent = "Initiale Konfiguration konnte nicht geladen werden.";
  }
})();
