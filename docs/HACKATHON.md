# Hackathon requirements

Checked on Friday 2027-01-01 (America/Cordoba, ART, UTC-3) against the official pages and the
DeepMind submission guide. If a summary and the official rules ever differ, the official rules win.

Kuntur Salida is one new codebase entered in **both** hackathons. Neither set of rules forbids
entering the same project in another hackathon.

| | Google DeepMind: Build the future with the Gemini API | Cognizant: Open Agentic Web Challenge |
|---|---|---|
| Page | https://cerebralvalley.ai/e/gemini-new-year-hackathon | https://cognizant-agenticweb.devpost.com/ |
| Closes | Sun 2027-01-10 23:59 PST = **Mon 2027-01-11 04:59 ART** | Mon 2027-01-11 08:00 PST = **Mon 2027-01-11 13:00 ART** |
| Our target | Submit both on **Sun 2027-01-10 around 18:00 ART** | same |
| Prizes | USD 50,000 (25k / 10k / 5k / five honorable mentions of 2k) | USD 10,000 (5k / 3k / 2k) + Mozilla Otari credits |

## Eligibility from Argentina

- **DeepMind / Cerebral Valley:** eligible. The guide lists where the contest is void: Italy,
  Quebec, Crimea, Cuba, Iran, Syria, North Korea, Sudan, Belarus, Russia and US-sanctioned
  territories. Argentina is not listed. Entrants must be the age of majority where they live.
  Solo builders or teams of up to four. Google / Cerebral Valley staff, judges and government
  employees cannot enter. A winner completes identity verification and a tax form (W-8BEN for
  non-US persons).
- **Cognizant / Devpost:** eligible. Excluded residents: places where US or local law prohibits
  participation, "including, but not limited to, Brazil, Quebec, Russia, Crimea, Cuba, Iran, and
  North Korea" and OFAC comprehensively sanctioned countries. Argentina is not listed. Individuals
  must be the age of majority where they live.
- Applications on Cerebral Valley "are approved in batches once eligibility is confirmed", so
  registration should happen early. Registration is done by Matt with his own account.

## Prior code ("must it be new?")

- **DeepMind:** "Build your core project newly between December 31, 2026, and January 10, 2027, as
  original work. Standard open-source libraries, authorized third-party APIs, Google AI Studio
  starter templates, and local Gemma 4 offline or hybrid features are welcome alongside the Gemini
  API. Disclose any starter templates, open-source packages, or third-party APIs transparently in
  your project write-up."
- **Cognizant:** "Projects must be either newly created by the Entrant or, if the Entrant's Project
  existed prior to the Hackathon Submission Period, must have been significantly updated after the
  start of the Hackathon Submission Period" (submission period started 2026-11-11). The submission
  must be the entrant's original work and solely owned by the entrant.

### Decision for this repository

Because DeepMind requires the core project to be new, **Kuntur Salida is written from scratch in
this repository**. No source file is copied from the existing private Kuntur weather app
(`Mattarzu/clima-cordoba`, production at https://kuntur-clima.pages.dev/, which is not modified).
Only domain knowledge is reused: which public data sources work (Open-Meteo), which storm signals
matter (CAPE, gusts, hourly precipitation, temperature by altitude), and the Córdoba mountain
presets.

Disclosure log of pre-existing material (keep this current):

| Item | Origin | Status |
|---|---|---|
| Source code of this repository | Written in this repository from 2027-01-01 | New |
| Code copied from `Mattarzu/clima-cordoba` | — | **None** |
| Domain knowledge (data sources, storm signals, Córdoba presets) | Earlier Kuntur work | Ideas only, no code |
| Third-party libraries / APIs | Listed in README "Third-party components" | To be disclosed in the write-up |

If any pre-existing code is ever copied in, add it to this table with the file, the origin and the
date, and disclose it in the Gemini write-up.

## Technical requirements

### DeepMind
- The submitted project **must call the Gemini API at runtime** (current models, preferably the
  official Google GenAI SDK), not mocks.
- **API keys stay server-side.** Scan the repository and the client bundle for hardcoded keys.
- No clinical medical or mental-health advice. This project contains **no medical content**.
- Live app public, no paywall, no login, kept online through judging (Fri 2027-01-15, or Mon
  2027-01-18 if judging extends).
- Judging: Stage 1 pass/fail (required fields, runtime Gemini use, working demo access). Stage 2:
  technical execution 40%, potential impact 25%, innovation and wow factor 20%, presentation and
  demo 15%.

### Cognizant
- A working open agentic website built with standard open web technologies that conforms to the
  Open Agentic Web MVP profile: https://github.com/cognizant-ai-labs/agentic-web
- The public site must contain: a publicly accessible conforming `.json` file describing an agent
  network and its capabilities; a `runtime` that runs the agent network in the browser; an
  interface for users or agents; optionally an interface to configure LLMs and keys; and the
  network should interact with the website, optionally with other agentic websites, and/or be
  callable by other agentic websites.
- Public files per spec: `agent-manifest.json`, the resolved `<network>.network.json`, peer links
  (`links.json`), CORS-enabled hosting.
- Interoperability checks (spec section 6): publish a two-agent network and manifest; run it in the
  browser with the default router and, if BYOK is offered, the user-selected path; call an internal
  agent and one grounded capability; after user approval load an exact named network from a second
  origin and run it locally; when a user key is active the second site never receives it and cannot
  change the router; private context is absent at the peer unless explicitly allowed; invalid
  network, composition cycle, over-budget request and denied origin stop with visible errors.
- Stage 1 is pass/fail conformance. Stage 2, equally weighted: technological implementation,
  design, potential impact (including tools shared with the community), quality of the idea.
- Mozilla Otari is optional. If used, the submission gives the Otari account email and one or two
  sentences on a problem faced with Otari and how it could improve.

## What to submit

### DeepMind (Cerebral Valley form)
- Project title and one-line pitch, up to 160 characters.
- Project description: problem solved, who it helps, how it works.
- Live working app URL, public, no paywall.
- Public GitHub repository with README (this repository).
- Public demo video, **60 to 120 seconds, in English** (or English subtitles), on YouTube, Vimeo or
  Loom, showing the working app within the first 20 seconds.
- Gemini API write-up, **150 to 300 words**, on runtime Gemini use, disclosing libraries, APIs and
  templates.
- Team members and optional focus area; eligibility checkbox.

### Cognizant (Devpost form)
- URL of the public open agentic website.
- Text description of features and functionality.
- Demo video **under 2 minutes**, showing the project running in a browser and including the
  entrant explaining the project, uploaded publicly to **YouTube**. No third-party trademarks or
  copyrighted music without permission.
- One or more screenshots.
- Optional: Otari email and feedback; links to extra tools shared with the community.

Video plan: one video of about 100–110 seconds, in English, narrated by Matt with his own voice,
published publicly on YouTube, used for both submissions. The app is shown live early in the video.

## License

Neither rule requires a specific license. DeepMind asks for a public repository with a README;
Cognizant requires the project to be the entrant's own work. This repository is **MIT** (see
`LICENSE`), which also lets the reusable pieces be shared with the community.

## Deployment (prepared, not created)

Two static sites on Cloudflare Pages plus one Cloudflare Worker that proxies Gemini with the key
stored as a Worker secret. **No Cloudflare site or deploy has been created yet.** See
`docs/DEPLOY.md` for the prepared configuration and what is still missing.
