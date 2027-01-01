# Kuntur Salida

Kuntur Salida helps hikers and trip leaders answer a question before they leave the trailhead.
**Does the route fit the weather window, including the way back?**

Pick a trail or load a GPX track. Add a photo of the sky or trail if it helps explain the
conditions. The planned briefing gives a **Go / Caution / No-Go** decision, the reasons behind
it, possible start and turnaround times, hazards and a gear checklist. Print the card to carry
it beyond coverage. Times can be unknown. Check official forecasts and local advice before
leaving, and reassess conditions along the way.

This project is under development for the Google DeepMind *Build the future with the Gemini API*
New Year hackathon and the Cognizant *Open Agentic Web Challenge*.
See [hackathon requirements](docs/HACKATHON.md) and [implementation contracts](docs/CONTRACTS.md).

## Demo

| Resource | Link |
| --- | --- |
| Kuntur Salida | Public URL pending |
| Kuntur Weather & Storm Peer | Public URL pending |
| English walkthrough | YouTube video pending |

The design below describes the target experience. Individual components may still be missing
from your checkout while work proceeds in parallel.

## How it works

```text
Hiker  -->  Kuntur Salida (site 1, browser)
              |-- GPX --> local trail profile
              |-- with approval --> Kuntur Weather & Storm Peer (site 2)
              |                     returns a named network to run in site 1
              |-- weather agent --> Open-Meteo forecasts
              |-- profile, forecast and optional photo
              |       --> Gemini proxy (Worker) --> Gemini API
              |       <-- structured briefing   <--
              +-- screen, read-aloud or printable card
```

1. The trail parser computes distance, ascent, descent and steep sections from GPX points.
   A range of hiking times gives the planner an estimate for the full trip.
2. The browser loads the weather network after the user approves its origin. The weather
   agent uses hourly signals such as gusts and precipitation to help identify when conditions
   could change along the route.
3. The proxy calls Gemini at runtime. The briefing combines the route, forecast and optional
   visual context. A printed card captures that moment and cannot receive forecast updates.

## Architecture

| Path | Responsibility |
| --- | --- |
| `apps/salida/` | Main static site, browser runtime, route input and briefing |
| `apps/weather-peer/` | Independent static site that publishes a reusable weather network |
| `packages/trails/` | Deterministic GPX parser and profile builder for browsers and Node |
| `workers/gemini-proxy/` | Chat and vision endpoints, origin checks, request limits and server-side Gemini access |
| `tests/` | Offline contracts, repository checks and static interoperability tests |

Each site publishes an `agent-manifest.json` that maps a network name to a resolved
`*.network.json` file and its entry agent. A separate `links.json` maps peer names to URLs.
The [Open Agentic Web MVP](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md)
lets a caller load the selected network and run it in its own browser with its own inference router.

## Accessibility

The interface targets keyboard navigation, visible focus, large text and a yellow-on-black
high-contrast mode. It respects `prefers-reduced-motion`. The decision appears in words so
color is optional. Read-aloud uses the browser's Web Speech API where available. The same
briefing remains available as text and in print.

## Privacy and keys

GPX parsing takes place in the browser. Forecast and map requests can reveal the area of a
trip. A Gemini request sends trip context and any selected photos through the proxy to Google.
Choose photos with sharing in mind. Peer contact requires approval, and private context stays
out of peer requests unless explicitly allowed.

Only the Worker reads `GEMINI_API_KEY`, stored as a Worker secret. Keep credentials out of
source files, browser bundles, URLs, network definitions and logs. Local tests require no
keys. See [deployment notes](docs/DEPLOY.md) for the planned hosting setup.

## Run locally

Use Git, Node.js 20 or 22 with npm, and [Gitleaks](https://github.com/gitleaks/gitleaks).
The root test suite uses Node's built-in tools and needs no dependency installation.

```sh
git clone https://github.com/Mattarzu/kuntur-salida.git
cd kuntur-salida
sh scripts/setup-hooks.sh
npm test
```

Once the site entry pages are present, serve the **repository root** with Python 3.
Salida imports the GPX module from `/packages/trails/index.js`. Serving only `apps/salida/`
makes that request return 404.

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

Open [Salida](http://127.0.0.1:8080/apps/salida/) and the
[weather peer](http://127.0.0.1:8080/apps/weather-peer/) for a static preview.
To test different origins, serve the peer separately in a second terminal with
`python3 -m http.server 8001 --bind 127.0.0.1 --directory apps/weather-peer`
and configure matching peer URLs and CORS headers. Live briefings need a configured proxy.

## Tests

Run `npm test` for automatic test discovery. Missing components produce explicit skips.
Before committing, run `gitleaks dir . --redact`. CI tests pushes and pull requests on
Node 20 and 22 and scans Git history. See [Testing](docs/TESTING.md) for individual
commands, coverage and browser checks.

## Third-party components

The planned integrations and their credits are listed here for both hackathons.

- Weather data by [Open-Meteo](https://open-meteo.com/) under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Show the source alongside forecasts.
- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL).
  Elevation data from SRTM and Sonny. Map style © [OpenTopoMap](https://opentopomap.org/about)
  (CC BY-SA). Keep attribution visible on the map.
- [Leaflet](https://leafletjs.com/) for interactive maps
  ([BSD 2-Clause](https://github.com/Leaflet/Leaflet/blob/main/LICENSE)).
- [Google Gemini API](https://ai.google.dev/gemini-api/docs) for multimodal reasoning and
  structured briefings through the Worker.

## Prior work

All project code has been written from scratch in this repository since **January 1, 2027**.
No code was copied from the earlier Kuntur weather app or other prior projects. Earlier work
informed the choice of weather sources, storm signals and Córdoba mountain presets.
See the [prior work disclosure](docs/PRIOR-WORK.md).

## License

Kuntur Salida is released under the [MIT License](LICENSE). Third-party data and libraries
retain their own terms.
