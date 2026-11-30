![Wakapi dashboard panel showing daily, weekly and all-time coding totals, top languages and projects, and a 12-month activity chart](preview.svg)

# Wakapi statistics

Connect your **self-hosted Wakapi** to DSH: 28 `wakapi_*` tools, a main-area dashboard panel, plus continuous file tracking and "AI coding" reporting.

## Features

- **28 tools**: query summary/stats/projects/heartbeats/badges/metrics/leaders, write heartbeats, set the API key, continuous tracking and AI reporting, plus a fallback `wakapi_api_request`.
- **Dashboard panel**: today / week / all-time totals, top languages and projects, 12-month activity chart.
- **Continuous tracking**: watch directories and report file changes via the local `wakatime-cli`.
- **AI coding reporting**: aggregate DSH per-turn changes/lines/tokens/model and post as `ai coding` heartbeats directly to Wakapi.

## Configuration

Point `baseUrl` in the configuration at your Wakapi (without `/api`), then call `wakapi_set_api_key` to store the API key.

## Note

The API key lives only in the DSH credential store — never in config, logs, or output. See the repository README and `docs/` for full usage.
