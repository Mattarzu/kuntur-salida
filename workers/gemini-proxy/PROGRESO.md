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
