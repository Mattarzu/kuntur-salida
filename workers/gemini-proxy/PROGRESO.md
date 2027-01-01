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
