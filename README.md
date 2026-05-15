# BVBW Live-Scoring Übersicht

Mobilfreundliche Übersicht für **laufende Partien** aus den BVBW-Einzelergebnissen.
Aktuell ist **8-Ball** als Standard aktiviert, **9-Ball** ist bereits vorbereitet.

## Features

- Aggregiert laufende Partien aus allen Klassen (z. B. Herren, Damen, Senioren)
- Auto-Refresh im Frontend (alle 20 Sekunden)
- API-Endpunkte für Konfiguration, Turnierliste und Live-Matches
- Für GitHub Codespaces optimiert (einfach starten und im Browser öffnen)

## Start in GitHub Codespaces

```bash
npm install
npm run dev
```

Danach den Port (Standard: `3000`) in Codespaces öffnen.

## Konfiguration

Standardwerte:

- `ACTIVE_DISCIPLINE=8-ball`
- `BVBW_SEASON=2025/2026`
- `LIVE_CACHE_TTL_MS=25000`

Beispielstart:

```bash
ACTIVE_DISCIPLINE=8-ball BVBW_SEASON=2025/2026 npm run dev
```

## 9-Ball vorbereitet

Du kannst später mit einem einzigen Schalter umstellen:

```bash
ACTIVE_DISCIPLINE=9-ball npm run dev
```

## API

- `GET /health`
- `GET /api/config`
- `GET /api/tournaments?discipline=8-ball`
- `GET /api/live?discipline=8-ball`
