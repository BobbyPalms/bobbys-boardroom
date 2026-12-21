# AGENTS.md

Read this before changing anything. Domain terms are in GLOSSARY.md.

Bobby's Boardroom prices every game on the board with its own Monte Carlo sim, then judges picks against sportsbook prices (the v7 price-gap engine). It logs calls before games start, grades them, learns from results, and serves a static React site with a Cloudflare Pages Functions API. The repo is public.

## Where things are
- Engine gate rules (settings in force, gap, bad listings, one side per market, the proof): `src/v7.js`; the gate itself (`pickBarV7`, `twoWayBar`, `v7Gap`) and the tracker core: `src/tracker.js` (no React); the UI: `src/boardroom.jsx`; Practice tab data: `src/practice.js`
- Engine settings: `src/settings.js` (list, defaults, ranges). The owner changes them in the hub (`hub/index.html`, served at `/hub`) through `GET/PUT /api/settings` (D1 table `engine_settings`); `scripts/pull-settings.mjs` copies the latest into `data/settings.json` before each data run; the site, tracker and data job apply it with `applySettings`
- Agent hub feed: `scripts/hub-feed.mjs` writes `data/hub.json` (data job runs, `Agent:` commits, proof per market)
- Tracker (logs calls, grades finals, learns): `scripts/track.mjs`, which imports `src/tracker.js` directly
- Data job: `scripts/update-data.mjs` (ESPN routes `src/routes.js`, odds `src/odds.js`, alerts `src/alerts.js`)
- Build and deploy workflow: `scripts/build.mjs`, `.github/workflows/site.yml`
- API: `functions/api/[[path]].js` (D1 setup: `scripts/setup-db.mjs`)
- Kalshi: `src/kalshi.js`
- Bet slips and outside tickets: `src/bets.js`, `src/ticket.js`
- Tests: `tests/*.test.mjs`, suite list in `tests/run.mjs`
- Practice data stub: `lib/practice-data.js`

## Hard rules
- Sportsbooks decide every pick, alert, blend weight, model input and the closing-line proof. Kalshi is display only. Never let a Kalshi price reach any of those.
- Data first. Labels, comments and UI strings must match what the numbers show. Check the output before you write the words.
- Never remove a feature, UI section or data field unless the owner asks. Ask first. If code is dead, mark it `// display/test only`.
- Engine thresholds come from `src/settings.js` (`ENGINE_SETTINGS`, `DEFAULTS`, `cleanSettings`). Never hard-code one: read `V7` from `src/v7.js`.
- Gate checks compare the price gap (`mev`), never the model EV (`ev`).
- Smallest complete change. Reuse existing helpers. Add no dependency without the owner's OK.

## Secrets and privacy
- No email addresses, secrets, tokens or keys in files, tests, logs or commits.
- The Odds API key lives only in the `ODDS_API_KEY` GitHub secret. It goes only in the `x-api-key` header, never in a URL, and is never written or logged.
- No login is listed in the code: the Practice allow-list lives in the Pages secrets `PRACTICE_HASHES` (SHA-256 of the lower-cased email) and `PRACTICE_VIEWERS`; `ACCESS_TEAM` holds the trusted Access team. The data job sets missing ones from D1 (`site.yml`, "Login secrets").

## Data and dates
- ESPN calls always take an Eastern-time date: use `ymd()` from `src/routes.js`. Do not build dates with UTC or local-time helpers.
- `lib/practice-data.js` must stay the committed empty stub. The build regenerates it, so run `git checkout lib/practice-data.js` after any build.
- Never commit `data/practice.json` or `package-lock.json`.

## Tests
- `npm test` runs every suite listed in `tests/run.mjs`. A new suite file must be added there.
- It must be green before you commit. Known flake: the leagues BASE sim check fails about 5% of runs; re-run once.
- Write behaviour tests, not checks that regex the source text.
- New non-trivial logic gets a test.

## Deploy and git
- Pushing to `main` runs `.github/workflows/site.yml`: data, track, build, deploy. It runs about every 5 minutes because each run queues the next. Its "Create the Cloudflare Pages project" step always fails, harmlessly (it is `continue-on-error`).
- Data snapshot commits from the bot land on `main` often. Run `git pull --rebase` before pushing, and retry on a ref-lock error.
- Upgrade agents commit on their own branch and do not push or rewrite history.
- Commit subject: plain English. Short body. Trailers:
  ```
  Agent: <agent name, upgrade agents only>
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: <session URL>
  ```

## Open issues (known, not yet fixed)
- `ACCESS_AUD` (the Access application's AUD tag) is not set, so a token from another app of the same Access team would pass the check.
- Old v7 entries have no `mev`; `gapOf` falls back to their model EV.
- Sport-menu emoji in `src/sportmenu.js` and `SPORT_CFG` are still emoji in source (drawn as line icons at render).
- History was rewritten on 2026-12-21 to remove a viewer email: commit IDs from Dec 13 on differ from older notes.
