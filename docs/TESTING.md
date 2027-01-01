# Testing Kuntur Salida

Run commands from the root of a Git checkout with Node.js 20 or 22, npm and Gitleaks.
The tests need no credentials, server or network connection.

```sh
sh scripts/setup-hooks.sh
npm test
node --test tests/contracts.test.js
node --test tests/repository.test.js
node --test tests/open-agentic-web.test.js
gitleaks dir . --redact
gitleaks git --redact --log-opts="--all" .
```

The first command enables the versioned pre-commit hook for this checkout. The last command
scans the history available locally. CI fetches full history before scanning and runs
`npm test` on both Node versions on each push and pull request.

## What the suite checks

- **Contracts.** Parse the JSON examples in sections A and B of [CONTRACTS.md](CONTRACTS.md).
  Exercise the nested profile fields, decision choices, nullable timestamps, local clock
  values and disclaimer. Validate the entire timestamp and check calendar days, including
  leap days, before applying time zone offsets. With the trails package present, compare
  repeated builds of a small GPX profile and check both UTC boundaries. An offset can
  push a four-digit GPX year into UTC year `-000001` or `+010000`.
- **Repository.** Inspect working copies of Git-tracked files for credential filenames,
  Google key patterns, private key headers and common token or key assignments. Findings
  identify paths without printing their contents. Stage new files to include them in this
  check. A separate terminology check covers tracked and unignored new files under
  `apps/` and `packages/`, including accented and mixed-case text. It allows the proxy's
  `/health` route, `health()` method and standalone health check labels. Line breaks
  within an HTML paragraph or Markdown paragraph count as spaces. The scan checks whole
  words before splitting camelCase identifiers. It recognizes Salida's filter patterns,
  prompt restriction, rejection examples and progress note while scanning the remaining
  text in those files. This is a source check, not a browser rendering test.
- **Open Agentic Web.** Check each site's manifests, network definitions and peer maps
  against the [MVP profile, sections 2 and 3](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md).
  Check unique names, entry agents, resolved network paths, router and peer policy fields,
  and named HTTPS peer URLs. Each internal call must name an agent or toolbox entry.
  External calls can use declared `link_slots`, the network's own `links.json` bindings,
  direct peer URLs or MCP URL descriptors. Loopback HTTP is accepted for local development.

## Reading skips

During parallel development, the GPX integration, terminology scan and each site's three
artifact checks can report `SKIP` with the missing input. Existing files are checked even
if a sibling file is absent. The contract examples and synthetic rejection cases run on
every checkout. Before submission, investigate any remaining skip and run the browser
checks below.

A local `hocon` path must resolve to a `.network.json` file relative to the manifest or
the site root. Query strings and fragments do not contribute to the filename or extension.
Literal and percent-encoded Unicode in the URL resolve to the same local filename.
This checkout has no deployment origin mapping. Absolute and protocol-relative network
URLs get an individual pending `SKIP`, even when a local path matches. Verify those
references against the published site. Other local checks still run.

## Browser checks before submission

1. Load both sites from distinct origins. Verify public JSON retrieval, CORS and the
   published two-agent network. Exercise an internal call and a grounded weather request.
2. Deny peer access, then approve the named peer in a fresh run. Confirm that approval
   precedes contact and that the selected network runs locally with the caller's router.
3. Verify that no credential or unapproved private context reaches the peer. Check visible
   errors for invalid network data, cycles, denied origins and exhausted budgets.
4. With the configured proxy, request a live Gemini briefing and compare the response
   with contract B. Test keyboard focus, contrast, reduced motion, read-aloud and print.

These steps require the integrated sites. A passing offline run alone cannot establish
runtime interoperability or live Gemini behavior.
