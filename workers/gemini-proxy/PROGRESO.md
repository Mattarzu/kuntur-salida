# B · Gemini proxy

Matt · feat/gemini-proxy · base ec980a9. Only the Worker and router package.
No deployment, live inference, third-party source reuse, credentials or changes to other slices.

Acceptance: exercise chat, vision, structured briefings, health, preflight, strict
limits, throttling and sanitized errors via mocked fetch, including a client round
trip. Run node --test and npm test (baseline 0 tests), inspect the diff and run
gitleaks before committing. Resolve Medium+ issues within four rounds.
Deliver the verified SHA and draft PR in the local report.

- Read the contracts, hackathon rules and prior work disclosure. Clean branch,
  no existing PR for B. Gitleaks missing from PATH, use the pinned release locally.
- Implemented the REST adapter, fixed-window limits, strict JSON and image
  checks, server-side policy, OpenAI tool history and the MIT browser client.
- The first 13 offline tests passed. Review added an allocation guard for large
  bodies, function argument validation and three more tests. All 16 pass.
- Checked Wrangler TOML and ignore rules. Gitleaks 8.21.2 checksum verified.
  Public origins, live model compatibility and browser integration remain pending.

## B fix 1 · QA on 4184200 · Matt · draft PR 3

Same paths and exclusions. Keep the Wrangler date. Require chat and vision 200
in workerd with a mock upstream and no redirect follow. Preserve parallel call
IDs with reversed results, validate omitted arguments, block health content in
briefings and retain HTTP error metadata for JSON null. Baseline npm test 16/16.
Run node --test workers/gemini-proxy/proxy.test.js, npm test and
node workers/gemini-proxy/workerd-smoke.js with Miniflare available.
Check SHA256SUMS and Gitleaks. Resolve Medium+ within four rounds. Report the
tested SHA and update the same draft.

- Reproduced chat 502 with zero upstream calls on the original code. Set up
  Miniflare 5 with explicit Worker modules and an in-process outbound stub.
  With manual redirects, both routes return 200 and reject 307 with 502.
  Each case makes one request to the original host. No live Gemini calls.
- Preserved IDs in both directions, validated missing arguments against the
  declaration and retained status and Retry-After for null JSON errors.
- Added screening before structured output, including partial briefings and SSE.
  The Spanish/English vocabulary filter has limited semantic coverage.
- Both Node commands pass 22/22. Temporary Gitleaks 8.21.2 verified against
  the release SHA-256. Hook active. No deployment or merge.

## B fix 2 · QA on a84d03a · Matt · draft PR 3

Same scope and exclusions. Reject medical output with a generic 502 before
chat, buffered SSE or vision emits content. Cover ES/EN terms, arbitrary nested
JSON and tool calls. Preserve weather and terrain briefings verbatim, including
Villa Dolores. Baseline 22/22. Run node --test workers/gemini-proxy/proxy.test.js,
npm test, node workers/gemini-proxy/workerd-smoke.js with Miniflare,
sha256sum -c workers/gemini-proxy/SHA256SUMS and Gitleaks. Resolve Medium+
within four rounds. Record the tested SHA in the local report and draft PR.

- Reproduced five clinical 200s and two weather 502s. All 12 new tests
  failed on the baseline. Screen joined text, tool calls and decoded JSON
  recursively, excluding only the matched geographic or weather phrase.
- Both Node commands pass 34/34. The five cases now return generic JSON 502
  without clinical text. Both valid briefings return 200 unchanged.
- Miniflare 5.20261217.1 / workerd 1.20261217.1 passed 9/9 with intercepted
  upstream, including all five blocked outputs. No live calls, merge or deploy.

## B fix 3 · QA on 7e7bff1 · Matt · draft PR 3

Merge origin/main normally into B. Keep the same paths and exclusions. Block
ES/EN clinical recommendations in all output modes with JSON 502 upstream_failure
before any SSE event. Preserve weather, terrain and sunshine duration verbatim,
including Villa Dolores, and reject mixed clinical text. Document lexical limits.
Compare with 34 Worker tests and 59 total after the merge. Run
`node --test workers/gemini-proxy/proxy.test.js`, `npm test`,
`node workers/gemini-proxy/workerd-smoke.js` (stub only),
`sha256sum -c workers/gemini-proxy/SHA256SUMS` and Gitleaks.
Resolve Medium+ within four rounds. Record the tested SHA in the report and PR.

- Merged 26a8ff4 in 28bc8f2 without conflicts. Baseline tests and 9/9 smoke
  checks passed with the original Worker.
- Reproduced each of the two clinical 200s and three weather 502s across
  twelve modes. Added ES/EN terms and required context for ambiguous words.
  A further regression caught a terrain phrase with "tiene una depresión".
- All twelve modes preserve the weather cases and reject clinical and mixed
  text with JSON 502 before publishing. Worker 202/202, repository 227/227
  including subtests. Miniflare 5.20261217.1 / workerd 1.20261217.1 passed
  12/12 with intercepted requests. No live inference or deployment.
