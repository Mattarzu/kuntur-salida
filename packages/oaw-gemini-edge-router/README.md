# @kuntur/oaw-gemini-edge-router

MIT · dependency-free browser / Node.js 20+ ES module for a
[publisher-funded Gemini Worker](../../workers/gemini-proxy/).
Import the file directly from your app or install this package from its local
directory. No registry publication is required.

```js
import { createRouter } from "./index.js"

const router = createRouter("https://proxy.example.org")
const answer = await router.chat({
  messages: [{ role: "user", content: "List the route details still needed." }]
})
console.log(answer.choices[0].message.content)
const briefing = await router.vision({ prompt: "Review a 6 km route with no forecast." })
console.log(briefing.decision, briefing.disclaimer)
```

Use the host's trusted HTTPS origin (HTTP allowed on localhost). Include your
site in the Worker's CORS allowlist. For an Open Agentic Web runtime that sends
its own requests, use `router.baseURL` as its default publisher-funded endpoint.
Never take a router override from a peer or include provider keys in messages.

`health()`, `chat(body)` and `vision({ prompt, images, schema })` resolve to JSON.
Pass a final `{ signal }` option for cancellation. Chat requests use non-streaming
mode. Vision defaults to no images and the Kuntur briefing schema.
HTTP errors expose `status`, `code` and `retryAfter` (seconds as a string or null).
The client omits credentials, rejects redirects and never retries paid calls.
