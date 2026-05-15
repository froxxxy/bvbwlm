const path = require("node:path");

const express = require("express");

const { ACTIVE_DISCIPLINE, DEFAULT_SEASON, DISCIPLINES } = require("./config");
const { fetchLiveMatches, fetchTournaments, getDisciplineConfig } = require("./bvbwClient");

const app = express();
const port = Number(process.env.PORT ?? 3000);

app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));

function resolveDiscipline(request) {
  const key = request.query.discipline ?? ACTIVE_DISCIPLINE;
  if (!DISCIPLINES[key]) {
    const available = Object.keys(DISCIPLINES).join(", ");
    const error = new Error(
      `Ungültige Disziplin "${key}". Erlaubt: ${available}`,
    );
    error.statusCode = 400;
    throw error;
  }
  return key;
}

app.get("/health", (_request, response) => {
  response.json({
    ok: true,
    activeDiscipline: ACTIVE_DISCIPLINE,
    season: DEFAULT_SEASON,
  });
});

app.get("/api/config", (_request, response) => {
  response.json({
    activeDiscipline: ACTIVE_DISCIPLINE,
    season: DEFAULT_SEASON,
    disciplines: Object.values(DISCIPLINES).map((discipline) => ({
      key: discipline.key,
      label: discipline.label,
    })),
  });
});

app.get("/api/tournaments", async (request, response, next) => {
  try {
    const disciplineKey = resolveDiscipline(request);
    const season = request.query.season ?? DEFAULT_SEASON;
    const tournaments = await fetchTournaments({ disciplineKey, season });
    response.json({
      disciplineKey,
      disciplineLabel: getDisciplineConfig(disciplineKey).label,
      season,
      tournaments,
      fetchedAt: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/live", async (request, response, next) => {
  try {
    const disciplineKey = resolveDiscipline(request);
    const season = request.query.season ?? DEFAULT_SEASON;
    const data = await fetchLiveMatches({ disciplineKey, season });

    response.json({
      ...data,
      disciplineLabel: getDisciplineConfig(disciplineKey).label,
    });
  } catch (error) {
    next(error);
  }
});

app.use((error, _request, response, _next) => {
  const statusCode = error.statusCode ?? 500;
  response.status(statusCode).json({
    error: statusCode === 500 ? "Interner Serverfehler" : error.message,
    details: statusCode === 500 ? undefined : error.message,
  });
});

app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`Live-Scoring Dashboard läuft auf Port ${port}`);
});
