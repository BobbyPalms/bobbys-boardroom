# Bobby's Boardroom

Monte Carlo sports simulator, slate ranker, live scoreboard and background results tracker. Runs entirely on its own: every number comes from the public routes documented in [pseudo-r/Public-ESPN-API](https://github.com/pseudo-r/Public-ESPN-API). No AI calls. The one key, for The Odds API (Pinnacle prices), lives only in the `ODDS_API_KEY` GitHub secret.

> Working on this repo? Read [AGENTS.md](AGENTS.md) first; domain terms are in [GLOSSARY.md](GLOSSARY.md).

**Tabs:** every sport and league ESPN lists (359 leagues, `src/leagues.js`). MLB · NFL · CFB · NBA · WNBA · NCAA men's (CBB) · NCAA women's (NCAAW) · NHL · Soccer (all 220 competitions ESPN covers) · Tennis (ATP + WTA singles) · MMA (all 48 promotions) · Baseball+ (college baseball and softball, winter leagues, WBC, Little League, Olympics) · Hoops+ (G League, NBL, FIBA, summer leagues, Olympics) · Football+ (CFL, UFL, XFL) · Hockey+ (NCAA men's and women's, Olympics, World Cup) · AFL · Rugby (25 union competitions) · Rugby League · Lacrosse (NLL, PLL, NCAA) · Field Hockey · Volleyball · Water Polo · Golf and Racing (leaderboards: a field of players, nothing simulated). ESPN lists cricket as a sport but no cricket leagues. `npm run leagues` refreshes the catalog.

## What feeds the algo
| Input | Route |
|---|---|
| Games, records, odds (open + current), weather, neutral site, final scores | `site/v2/.../scoreboard` |
| Every team's scoring for every season (history) | `apis/v2/.../standings?season=` |
| Officials, injuries, season series, ATS records | `site/v2/.../summary?event=` |
| NFL / CFB QB ratings | core `.../qbr/0` (schedule-adjusted QBR) |
| NHL probable goalies' save %, starts, last season | core `.../athletes/{id}/statistics` |
| Tennis matches, UFC fights | `tennis/{atp,wta}/scoreboard`, `mma/ufc/scoreboard` |
| Public % of bets and money (moneyline, spread, total) | Action Network public scoreboard (consensus tickets / money), DraftKings Network betting splits (DraftKings bets / handle) |

Team sports: pooled multi-season ratings (Kalman across every season, older seasons fade), starters, QB, weather, rest, line movement, officials' scoring tendencies → 10,000 sims → priced against the posted odds, graded A/B/C, ranked by Kelly score. Tennis / MMA: Elo from every match / fight on record, fitted and tested on later results the fit never saw (no odds on these routes, so they're model picks). Public bet / money % aren't on the ESPN routes, so the data job pulls them every run from Action Network and DraftKings Network; the sharp side comes from line movement first, then money vs tickets.

## How it runs
One workflow, `.github/workflows/site.yml`, about every 5 minutes (each run queues the next):
1. restores the previous run's data (Actions cache),
2. refreshes `data/` from the routes (`scripts/update-data.mjs`; the first run backfills every season / match),
3. tracks results (`scripts/track.mjs`): prices every game on today's board with the site's own engine and logs it before it starts, grades every started game from the final score, and learns from every graded game (scoring level, home edge, weight against the closing line) into `data/learned.json`,
4. builds the app and deploys it with the data: Cloudflare Pages behind Cloudflare Access when the Cloudflare secrets are set, otherwise GitHub Pages,
5. once a day commits the long-term records (history, matches, ratings, officials, results) to the repo.

**Every game is logged and archived.** The tracker logs a call on every game on the board, thin-data games included (graded and learned from, never offered as a bet). A game that finishes without a pre-game call has one rebuilt from pre-game data (the final's closing odds, both teams' numbers with this game taken back out), marked `late`. And every finished game in every league, call or no call, is archived in `data/games/<SPORT>/<YYYY-MM-DD>.json`: the full box score (team stats, every player's line, scoring, leaders, closing lines, win probability), the game rundown, and the post-game review of the algo's call (the pre-game rundown, section by section, checked against what happened). The archive is committed every run and isn't shipped with the site.

Nobody has to open the site for tracking or learning to happen. The site reads the live routes straight from the browser (picks, and the home screen's live scores: games in progress for the chosen sport, otherwise every game today) and `learned.json` from itself.


## Friends-only hosting (Cloudflare Pages + Access, free)
1. Cloudflare account → **My Profile → API Tokens → Create Token → Custom token** with *Account → Cloudflare Pages → Edit*. Copy the token and your **Account ID** (Workers & Pages overview, right side).
2. GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**: `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. The next run deploys to `https://bobbys-boardroom.pages.dev` instead of GitHub Pages.
3. Cloudflare **Zero Trust → Access → Applications → Add an application → Self-hosted**: domain `bobbys-boardroom.pages.dev` (add `*.bobbys-boardroom.pages.dev` too, for preview URLs). Policy: **Allow**, *Include → Emails* = you and your friends. Login method: one-time PIN (a code is emailed; no passwords to share).
4. GitHub repo → **Settings → Pages → Unpublish site**, so the old public copy goes away.

The repo itself stays public (a private repo would run out of free Actions minutes at one run every 5 minutes).

## Run locally
```
npm install
npm run build      # -> dist/
npm run data       # refresh data/ (--backfill re-pulls every season)
npm test           # parsers, ratings, data job, background tracker (no network)
```

Data credits: MLB 1901–2025 baked history from the Lahman Baseball Database (CC BY-SA 3.0); NFL 1999–2025 from nflverse/nfldata (CC BY 4.0).
