# Contracts between slices

These contracts let the slices be built in parallel without overlapping files. Change a contract
only through a PR that updates this file.

## Ownership

| Slice | Owner paths |
|---|---|
| A. Trails | `packages/trails/**`, `fixtures/gpx/**` |
| B. Gemini proxy | `workers/gemini-proxy/**`, `packages/oaw-gemini-edge-router/**` |
| C. Interface | `apps/salida/**`, `apps/weather-peer/**` |
| D. Tests, CI, README | `tests/**`, `.github/workflows/ci.yml`, `README.md`, root `package.json` |

Shared docs live in `docs/`. Do not edit another slice's paths.

## A. Trail profile (`packages/trails`)

Pure JavaScript ES module, no DOM dependency, runs in the browser and in Node.

```js
import { parseGpx, buildProfile } from "@kuntur/trails";
const track = parseGpx(gpxText);          // throws TrailError with .code on invalid input
const profile = buildProfile(track, {});  // deterministic
```

`profile` shape:

```json
{
  "name": "string",
  "distanceKm": 0,
  "ascentM": 0,
  "descentM": 0,
  "minElevationM": 0,
  "maxElevationM": 0,
  "startTime": "ISO-8601 or null",
  "points": [{ "lat": 0, "lon": 0, "ele": 0, "distKm": 0 }],
  "segments": [{ "fromKm": 0, "toKm": 0, "gradePct": 0 }],
  "bounds": { "minLat": 0, "minLon": 0, "maxLat": 0, "maxLon": 0 },
  "estimatedHours": { "low": 0, "high": 0 },
  "warnings": ["string"]
}
```

`estimatedHours` is a hiking-time estimate (Naismith-style: distance plus ascent), not a safety guarantee.

## B. Gemini proxy (`workers/gemini-proxy`)

- `POST /api/v1/chat/completions` — OpenAI-compatible body (`messages`, optional `response_format`), forwarded to Gemini.
- `POST /api/v1/vision` — `{ "prompt": string, "images": [{ "mimeType": "image/jpeg", "data": "<base64>" }], "schema": object? }`.
- `GET /api/v1/health` — `{ "ok": true }`, never reveals configuration.
- The Gemini key is read only from the Worker secret `GEMINI_API_KEY`.
- CORS: allow the two Pages origins (configurable), answer `OPTIONS`.
- Rate limit per client IP; respond `429` with `Retry-After` when exceeded.
- Errors are JSON `{ "error": { "code": string, "message": string } }` and never echo the key or upstream headers.
- Image limits: at most 3 images, at most ~4 MB each, only jpeg/png/webp.

Structured briefing returned to the UI (also the Gemini structured output schema):

```json
{
  "decision": "go | caution | no-go",
  "summary": "string",
  "reasons": ["string"],
  "safeWindow": { "start": "HH:MM or null", "turnaround": "HH:MM or null" },
  "hazards": ["string"],
  "gearChecklist": ["string"],
  "readAloud": "string",
  "disclaimer": "Informational only. Check official forecasts and local advice."
}
```

No medical advice in any field.

## C. Interface

Static sites, no build step required to deploy. Calls A as an ES module and B over HTTPS.
Accessible mode: high contrast (yellow/black), large text, visible focus, keyboard navigation,
read-aloud with the browser Web Speech API, respects `prefers-reduced-motion`.
Publishes the Open Agentic Web files: `agent-manifest.json`, `<network>.network.json`, `links.json`, and the browser runtime.
