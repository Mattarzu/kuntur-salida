# Deployment (prepared, not deployed)

Nothing has been created on Cloudflare yet. Creating the Pages projects and the Worker needs
Matt's OK and a Cloudflare credential that is never stored in this repository.

## Planned pieces

| Piece | Kind | Source | Status |
|---|---|---|---|
| Kuntur Salida (main app) | Cloudflare Pages | `apps/salida/` | prepared |
| Kuntur Weather & Storm Peer | Cloudflare Pages | `apps/weather-peer/` | prepared |
| Gemini proxy | Cloudflare Worker | `workers/gemini-proxy/` | prepared |

## Worker secret

The Gemini API key is a Worker secret, set by the owner from their own machine:

```sh
npx wrangler secret put GEMINI_API_KEY
```

Never commit the key, `.dev.vars` or any `.env` file.

## Still missing

- Matt's OK to create the two Pages projects and the Worker.
- A Cloudflare API token with Pages and Workers edit permission, provided outside chat.
- The Gemini API key, stored by Matt in the bot vault (never in chat) and then set as the Worker secret.
- Final public URLs, to be written into the manifests, `links.json` and the README.
