# Kuntur Salida Gemini proxy

Dependency-free Cloudflare module Worker. It calls Gemini
[`generateContent`](https://ai.google.dev/api/generate-content) over REST with a
server-side `x-goog-api-key` header and a 30-second timeout. The Worker rejects
upstream redirects with 502 without following them. The client never needs a
provider key. This configuration has not been deployed.

## Local setup

From the repository root, run the offline tests with Node.js 20+.

```sh
node --test workers/gemini-proxy/proxy.test.js
```

To check both POST routes in workerd with the configured compatibility date,
run the optional smoke test with Miniflare available to Node. It intercepts
all outbound fetches locally and uses a random test value for the key.

```sh
node workers/gemini-proxy/workerd-smoke.js
```

For a local Worker, change into this directory and run `wrangler dev` with
Wrangler installed. Health and preflight work without credentials. To opt into
live requests, set `GEMINI_API_KEY` in a private local `.dev.vars` file in this
directory (ignored by Git) and restart Wrangler. Live requests send prompts,
history, tool results and photos to Google and can incur charges. Only send
data the user agreed to share.

For an approved deployment, the owner runs `wrangler secret put GEMINI_API_KEY`
here and enters the value at the prompt. Keep secrets out of source, URLs,
command arguments and public vars. Confirm the account can use the configured
[model](https://ai.google.dev/gemini-api/docs/models) and replace the two planned
Pages origins in `wrangler.toml` with the actual URLs first. The Worker selects
`GEMINI_MODEL` and ignores client model hints.

## HTTP examples

```sh
base=http://localhost:8787/api/v1
curl -i "$base/health"
curl -i -X OPTIONS "$base/vision" \
  -H 'Origin: https://kuntur-salida.pages.dev' \
  -H 'Access-Control-Request-Method: POST' \
  -H 'Access-Control-Request-Headers: Content-Type'
```

Health returns only `{"ok":true}`. It does not test Gemini. The following POSTs
require a configured secret and make live model requests.

```sh
curl -i "$base/chat/completions" -H 'Content-Type: application/json' \
  -d '{"messages":[{"role":"user","content":"Which route details are missing?"}]}'

curl -i "$base/vision" -H 'Content-Type: application/json' \
  -d '{"prompt":"Brief a 4 km trail with no current forecast. Flag uncertainty.","images":[]}'

# Use a local PNG and a custom schema. Base64 goes through stdin.
{ printf '%s' '{"prompt":"Describe the sky.","images":[{"mimeType":"image/png","data":"'
  base64 < sky.png | tr -d '\r\n'
  printf '%s' '"}],"schema":{"type":"object","properties":{"sky":{"type":"string"}},"required":["sky"]}}'
} | curl -i "$base/vision" -H 'Content-Type: application/json' --data-binary @-
```

### Chat and Open Agentic Web

Set the host's default router base URL to the Worker origin plus `/api/v1`.
Use publisher-funded mode without an Authorization header. Keep any visitor-selected
router and its credentials separate. See the [client](../../packages/oaw-gemini-edge-router/)
and [Open Agentic Web](https://github.com/cognizant-ai-labs/agentic-web).

- `POST /api/v1/chat/completions` accepts up to 100 text messages (system,
  developer, user, assistant and tool), including at least one user turn.
  The result is in `choices[0].message.content`. Chat bodies are capped at 256 KiB.
- Optional `response_format.type` values are `text`, `json_object` and
  `json_schema` (provide `json_schema.name` and `json_schema.schema`).
  JSON results remain strings inside the assistant message. Use a single
  token cap (`max_tokens` or `max_completion_tokens`, 1–8192, default 4096).
- Up to 32 function tools with automatic choice are supported separately from
  structured output. Preserve tool call IDs and `extra_content` across turns.
  Return each result with its matching `tool_call_id`, even for parallel calls
  to the same function. Missing arguments become `{}` if the schema allows it.
  The host must approve, validate and execute calls. The Worker only maps them.
- `stream: true` returns one buffered SSE delta after validation, then `[DONE]`.
  There is no incremental token delivery. Unsupported fields return 400.

### Vision and briefings

`POST /api/v1/vision` accepts a nonblank prompt (up to 32,768 characters) and
`images` (0–3 entries, up to 4 MiB decoded each, 17 MiB total JSON body).
Use canonical padded base64 without a data URL prefix or whitespace. The Worker
checks MIME and file signatures for JPEG, PNG and WebP. Gemini decodes the image.
Large bodies also have a 65,536 character cap on commas, braces and brackets.

Without `schema`, the response is the [section B briefing](../../docs/CONTRACTS.md)
as a JSON object. The Worker checks all fields, the three decision values,
24-hour times or null, and the exact disclaimer. The system instruction forbids
medical advice and requires a reminder to check official forecasts.

With `schema`, the response is the validated object. The shared JSON Schema
subset uses an object root, typed properties, arrays with items, scalar enums,
nullable types, required keys, boolean additionalProperties, title and description
(up to 16,384 serialized characters and 8 nested levels). Schemas that declare
both decision and safeWindow must produce a complete briefing.

### Output screening

Before sending chat, buffered SSE or vision results, the Worker screens the
joined chat text, tool calls and all decoded JSON keys and string values,
including nested arrays and custom fields. This is a **best-effort lexical
filter** for Spanish and English. A match returns HTTP 502 with JSON error code
`upstream_failure` before any event is sent. It can miss paraphrases or flag
benign wording. Schema checks cannot establish factual accuracy.

The filter looks for clinical context around ambiguous words. For example,
`depresión mental` and `riesgo de insolación` trigger a match. Weather and terrain
phrases such as `depresión barométrica`, `depresión poco profunda del terreno`
and `ocho horas de insolación en Villa Dolores` pass unchanged. A separate
clinical phrase in the same output still blocks the whole response.

## Limits and errors

- Exact comma-separated `ALLOWED_ORIGINS` entries, no trailing slash. OPTIONS
  permits the route method and Content-Type. For a local browser, override
  `ALLOWED_ORIGINS` with `wrangler dev --var ALLOWED_ORIGINS:http://localhost:8080`.
  Requests without Origin are accepted. CORS cannot authenticate a caller.
- The two POST routes share 12 attempts per IP per UTC minute, including invalid
  bodies. The counter uses Cloudflare's CF-Connecting-IP or one fallback bucket
  locally. Each isolate holds up to 10,000 IPs and rejects new IPs when full.
  Restarts, multiple isolates and window boundaries permit bursts. Set provider
  quotas and use coordinated rate limiting for a hard spending limit.
- Errors use `{"error":{"code":"...","message":"..."}}`. Expect 400 for invalid
  input, 403 for denied origins/preflight, 404/405 for routing, 413 for size,
  415 for media type, 429 with Retry-After in seconds, 502 for failed, blocked
  or malformed model responses, and 503 when unavailable. Upstream error bodies
  and headers are discarded. The Worker does not log request or response data.
