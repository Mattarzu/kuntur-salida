# Kuntur Salida

Open agentic mountain and storm safety network. Built for the Google DeepMind *Build the future
with the Gemini API* New Year hackathon and the Cognizant *Open Agentic Web Challenge*.

> Work in progress. The live demo link will be added here before submission.

Kuntur Salida helps hikers decide whether it is safe to start a mountain outing. You pick a trail
or load a GPX file, optionally add a photo of the sky or the trail, and the app combines the trail
profile, a hyperlocal storm forecast and Gemini's reading of the photo and route into a clear
**Go / Caution / No-Go** briefing, a safe time window and a printable offline card.

It is built as two interoperable agentic sites:

- **Kuntur Salida**, the main app.
- **Kuntur Weather & Storm Peer**, a reusable weather and storm agent site that other agentic
  sites can load after the user consents.

An accessible mode offers high contrast, large text and read-aloud. The project gives no medical advice.

## Repository layout

| Path | Content |
|---|---|
| `packages/trails/` | GPX / trail parser and elevation profile |
| `workers/gemini-proxy/` | Cloudflare Worker proxy for the Gemini API (server-side key, rate limit) |
| `apps/salida/` | Main accessible web app |
| `apps/weather-peer/` | Weather and storm peer site |
| `docs/` | Hackathon requirements, contracts, deployment notes |

## Development

```sh
git clone https://github.com/Mattarzu/kuntur-salida.git
cd kuntur-salida
sh scripts/setup-hooks.sh   # enables the gitleaks pre-commit hook (requires gitleaks)
npm test
```

## License

[MIT](LICENSE)
