![Wakapi dashboard panel showing daily, weekly and all-time coding totals, top languages and projects, and a 12-month activity chart](preview.svg)

# Wakapi statistics

Connect your **self-hosted Wakapi** to DSH: read it in a main-area dashboard and automatically report your local file activity to it.

## Features

- **Dashboard panel (read)**: today / week / all-time totals, top languages and projects, 12-month activity chart.
- **AI coding reporting (automatic)**: per DSH turn, report changes/lines/tokens/model automatically — no directory needed.
- **Continuous file tracking (optional)**: watch configured directories and report file changes via the local `wakatime-cli`.

## Configuration

Point `baseUrl` at your Wakapi (without `/api`); the API key lives in the DSH credential store (`WAKAPI_API_KEY`); set `trackingPaths` to the directories to watch.

## Note

No AI tools. The API key is never written to config, logs, or output. See the repository README and `docs/` for full usage.
