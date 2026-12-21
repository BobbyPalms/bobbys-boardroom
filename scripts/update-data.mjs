// GitHub data job (every 15 min, plus on demand). Builds data/ for the site:
//   history/<SPORT>.json     every team's scoring for every season the standings route has
//   live/<SPORT>.json        yesterday / today / tomorrow: every game, status, score, odds
//   lines/<SPORT>.json       line snapshots per game (spread, total, moneylines) when they change
//   splits/<SPORT>.json      public % of bets and money (Action Network + DraftKings Network), every run
//   officials/<SPORT>.json   each finished game's officials with its final score (referee tendencies)
//   matches/<SPORT>/<YEAR>.json  tennis matches / UFC fights, every one on record
//   ratings/<SPORT>.json     Elo for every player / fighter, fitted and back-tested on held-out matches
//   matchups/<SPORT>.json    every team's season stats, offense and what it allows, ranked across its league (the
//                            rundown's unit-vs-unit matchups; display only, the engine never reads it)
//   weather/<SPORT>.json     National Weather Service game-time weather for every outdoor US game in the next week
//                            (venues placed once in weather/venues.json with their NWS forecast grid)
//   odds/<SPORT>.json        every US sportsbook's moneyline, spread and total per game (The Odds API, paced to the
//                            plan's credits; odds/meta.json keeps the credits left and when each sport was pulled)
//   news/injuries.json       ESPN's league injury reports: the latest status of every listed player and every status flip
//                            in the last 3 days (key players marked), for the "news before prices" alerts
//   results/<SPORT>.json     the season's game log: every finished game, with its closing spread and total where the
//                            lines were on file (the power ratings, engine v4, are fitted on it)
// State carries over between runs through the deployed site (scripts/restore-state.mjs) and a daily commit.
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from "fs";
import { powerTeamUrl, parsePower, SPLITS, anSplitsUrl, dkSplitsUrl, parseANSplits, parseDKSplits } from "../src/routes.js";
import { ROUTES, TEAM_SPORTS, scoreboardUrl, standingsUrl, summaryUrl, parseStandings, leagueAvg, parseScoreboard, parseSummary, finalsFrom, espnSeason, ymd, makeBoards, seasonStartYear, resultRows, SEASON_START, ALL_BOARD, allBoardUrl, splitAllBoard } from "../src/routes.js";
import { MU_FAMILY, MU_SOCCER, statsUrl, seasonUrl, buildLeague, allowedFromGames } from "../src/matchups.js";
import { NWS, WEATHER_SPORTS, GAME_HOURS, outdoorGames, geoQueries, nominatimUrl, parsePoint, hourlyFor, gridFor, alertsFor, obsOf, gameWeather, gameWindow } from "../src/weather.js";
import { parseInjuries, diffInjuries, severity } from "../src/alerts.js";
import { athleteSeasonUrl, playerRating } from "../src/routes.js";
import { bsDayUrl, bsMatchUrl, bsMatchPaths, bsBlocked, parseBsMatch, BS_KEYS } from "../src/besoccer.js";
import { ODDS_KEYS, CREDITS_PER_CALL, sportsUrl, eventsUrl, oddsUrl, oddsHeaders, parseEvent, matchEvents, storeEvent, pace, AN_LEAGUE, AN_KEYS, anBooksUrl, parseANBoard, parseANLiveBoard, keepOthers, oddsKeyFor, gapMarketsSoon, freshBooks, consensus } from "../src/odds.js";
import { parseTennis, parseUFC, fitElo, tennisProfiles, h2hShard } from "../src/ratings.js";
import { applySettings, bookFreshMs } from "../src/v7.js";
// the owner's engine settings (copied from the hub before this script); missing or unreadable = the defaults
try { applySettings(JSON.parse(readFileSync("data/settings.json", "utf8"))); } catch (_) { /* defaults */ }

const FORCE_BACKFILL = process.argv.includes("--backfill");
const ONLY = (process.argv.find(a => a.startsWith("--sports=")) || "").slice(9).split(",").filter(Boolean);
const UA = { "User-Agent": "bobbys-boardroom-data-job/1.0", Accept: "application/json" };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let calls = 0, fails = 0;
async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try { calls++; const r = await fetch(url, { headers: UA }); if (r.ok) return await r.json(); if (r.status === 404 || r.status === 400) return null; }
    catch (_) { /* network blip */ }
    await sleep(700 * (i + 1));
  }
  fails++; return null;
}
async function pool(items, size, fn) { const out = []; let i = 0; await Promise.all(Array.from({ length: size }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } })); return out; }
const read = (p, d) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch (_) { return d; } };
// one scoreboard per league per day; soccer, MMA, rugby and golf read every league in one call (src/routes.js)
const BOARDS = makeBoards(async url => { const j = await get(url); if (!j) throw new Error("no board"); return j; });
// write only when the content (ignoring the timestamp) changed, so unchanged files never churn
function write(p, o) {
  const body = JSON.stringify({ ...o, updated: undefined });
  const old = existsSync(p) ? JSON.stringify({ ...read(p, {}), updated: undefined }) : null;
  if (old === body) return false;
  mkdirSync(p.split("/").slice(0, -1).join("/"), { recursive: true });
  writeFileSync(p, JSON.stringify({ ...o, updated: new Date().toISOString() }));
  return true;
}
const startYearNow = sport => seasonStartYear(sport, new Date());
const sports = ONLY.length ? ONLY : Object.keys(ROUTES);
// Standings and the UFC schedule change slowly: refresh them hourly (first run of each hour), live boards every run.
// Runs come every few minutes now, so the slow jobs (standings history, UFC year list) go by the clock of the last
// time they ran, kept in data/meta/jobs.json, not by the minute of the hour.
const JOBS = (() => { try { return JSON.parse(readFileSync("data/meta/jobs.json", "utf8")); } catch (_) { return {}; } })();
const due = (name, mins) => FORCE_BACKFILL || process.argv.includes("--all") || !(Date.now() - Date.parse(JOBS[name] || 0) < mins * 60e3);
const HOURLY = due("hourly", 55);

// ---- 1. team history: standings for every season back as far as the route goes ----
async function history(sport) {
  const file = `data/history/${sport}.json`, backfill = FORCE_BACKFILL || !existsSync(file);
  const H = read(file, { teams: {}, lg: {}, done: {} }), now = startYearNow(sport);
  await pool(ROUTES[sport].leagues, 6, async league => {
    const years = backfill ? Array.from({ length: now - 1969 }, (_, i) => now - i) : [now, now - 1];
    let empty = 0;
    for (const y of years) {
      const key = `${league}:${y}`;
      if (H.done[key] && y < now - 1 && !FORCE_BACKFILL) { empty = 0; continue; }   // a backfill re-pulls every season
      const teams = parseStandings(await get(standingsUrl(sport, league, espnSeason(sport, y))));
      const ids = Object.keys(teams);
      if (!ids.length) { if (++empty >= 3) break; continue; }
      empty = 0;
      const lg = leagueAvg(teams);
      H.lg[key] = lg;
      for (const id of ids) {
        const t = teams[id], rows = (H.teams[id] || []).filter(r => !(r[0] === y && r[5] === league));
        rows.push([y, t.gp, +t.gpg.toFixed(3), +t.gaa.toFixed(3), lg ? +lg.toFixed(3) : null, league, t.abbr]);
        H.teams[id] = rows.sort((a, b) => a[0] - b[0]);
      }
      if (y < now) H.done[key] = true;
      await sleep(80);
    }
  });
  write(file, H);
}

// ---- the season game log: data/results/<SPORT>.json ----
// { season, leagues: { slug: { t: { teamId: abbr }, g: { eventId: [day, homeId, awayId, homeScore, awayScore, neutral,
//   closing home spread | null, closing total | null] } } }, back: { key: last day backfilled } }
function resultsFile(sport) {
  const season = startYearNow(sport), R = read(`data/results/${sport}.json`, null);
  return R && R.season === season && R.leagues ? R : { season, leagues: {}, back: {} };
}
function addResult(R, league, r, line) {
  const lg = (R.leagues[league] = R.leagues[league] || { t: {}, g: {} }), old = lg.g[r.id];
  lg.t[r.h] = r.ha; lg.t[r.a] = r.aa;
  const sp = line && line[1] != null ? -line[1] : old?.[6] ?? null, tot = line && line[2] != null ? line[2] : old?.[7] ?? null;
  lg.g[r.id] = [r.day, r.h, r.a, r.hs, r.as, r.neutral ? 1 : 0, sp, tot];
}
// Everything from the start of the season to two days ago, one day per request (the same request the live boards
// make), a few days each run until it has caught up. Single-league tabs and the sports with an "all leagues" board;
// the other many-league tabs fill in from the live boards as their games are played.
async function backfillResults(sport, R, active) {
  const r = ROUTES[sport], all = ALL_BOARD.has(r.sport) && r.leagues.length > 1;
  if (!active || !(all || r.leagues.length === 1) || R.back.done) return;
  const start = Date.UTC(R.season, SEASON_START[sport] ?? 7, 1), end = Date.now() - 2 * 864e5;
  let t = R.back.day ? Date.parse(`${R.back.day.slice(0, 4)}-${R.back.day.slice(4, 6)}-${R.back.day.slice(6, 8)}T00:00:00Z`) + 864e5 : start, budget = 14;
  for (; t <= end && budget > 0; t += 864e5, budget--) {
    const d = ymd(new Date(t + 12 * 3600e3)), j = await get(all ? allBoardUrl(sport, d) : scoreboardUrl(sport, r.leagues[0], d));
    if (!j) break;                                           // try this day again next run
    if (all) { for (const [league, b] of Object.entries(splitAllBoard(sport, j))) for (const row of resultRows(b)) addResult(R, league, row, null); }
    else for (const row of resultRows(j)) addResult(R, r.leagues[0], row, null);
    R.back.day = d;
    await sleep(60);
  }
  if (t > end) R.back.done = true;
}
// closing lines the results tracker logged before each game (it has them back to the site's first day)
function linesFromTrack(sport, R) {
  const dir = `data/track/${sport}`;
  if (!existsSync(dir)) return;
  const by = new Map();
  for (const f of readdirSync(dir)) for (const g of Object.values(read(`${dir}/${f}`, { games: {} }).games || {})) {
    if (!g?.mkt || g.mkt.awaySpread == null || g.mkt.total == null || !g.home?.abbr || !g.away?.abbr) continue;
    const k = `${g.home.abbr}|${g.away.abbr}`; (by.get(k) || by.set(k, []).get(k)).push([Math.floor(Date.parse(`${g.day}T12:00:00Z`) / 864e5), -g.mkt.awaySpread, g.mkt.total]);
  }
  if (!by.size) return;
  for (const lg of Object.values(R.leagues)) for (const row of Object.values(lg.g)) {
    if (row[6] != null && row[7] != null) continue;
    const hit = (by.get(`${lg.t[row[1]]}|${lg.t[row[2]]}`) || []).find(x => Math.abs(x[0] - row[0]) <= 1);
    if (hit) { row[6] = hit[1]; row[7] = hit[2]; }
  }
}

// ---- 2. live boards, 3. line snapshots, 4. officials (team sports) ----
async function live(sport) {
  const days = [-1, 0, 1].map(k => ymd(new Date(Date.now() + k * 864e5)));
  const L = { days: {} }, lines = read(`data/lines/${sport}.json`, {}), offs = read(`data/officials/${sport}.json`, {});
  const RES = resultsFile(sport);
  const finals = [];
  const jobs = [];
  for (const d of days) for (const league of await BOARDS.leaguesOn(sport, d)) jobs.push([league, d]);
  const boards = await pool(jobs, 6, ([league, d]) => BOARDS.board(sport, league, d).catch(() => null));
  for (let i = 0; i < jobs.length; i++) {
    const [league, d] = jobs[i], j = boards[i];
    if (!j) continue;
    const games = parseScoreboard(j, sport, { league });
    (L.days[d] = L.days[d] || []).push(...games.map(g => ({ id: g.id, league, date: g.date, state: g.state, status: g.statusText, neutral: g.neutral, venue: g.venue,
      away: { id: g.away.id, abbr: g.away.abbr, name: g.away.name, score: g.away.score, rec: g.away.rec }, home: { id: g.home.id, abbr: g.home.abbr, name: g.home.name, score: g.home.score, rec: g.home.rec }, mkt: g.mkt })));
    for (const g of games) if (g.mkt && g.state === "pre") {
      const snap = [Date.now(), g.mkt.awaySpread, g.mkt.total, g.mkt.homeML, g.mkt.awayML], arr = (lines[g.id] = lines[g.id] || []), last = arr[arr.length - 1];
      if (!last || last.slice(1).join() !== snap.slice(1).join()) arr.push(snap);
    }
    for (const f of finalsFrom(j)) finals.push({ ...f, league });
    for (const r of resultRows(j)) addResult(RES, league, r, (lines[r.id] || []).at(-1));   // closing line = the last snapshot before the start
  }
  await backfillResults(sport, RES, Object.values(L.days).some(a => a.length > 0));
  linesFromTrack(sport, RES);
  write(`data/results/${sport}.json`, RES);
  let budget = 40;
  for (const f of finals) {
    if (offs[f.id] || budget <= 0) continue;
    const s = parseSummary(await get(summaryUrl(sport, f.league, f.id))); budget--;
    offs[f.id] = { d: f.date.slice(0, 10), o: (s.officials || []).map(o => o.name + (o.role ? `|${o.role}` : "")), h: f.home, a: f.away, hs: f.hs, as: f.as };
  }
  const cutoff = Date.now() - 4 * 864e5;
  for (const [id, arr] of Object.entries(lines)) if (!arr.length || arr[arr.length - 1][0] < cutoff) delete lines[id];
  write(`data/live/${sport}.json`, L); write(`data/lines/${sport}.json`, lines); write(`data/officials/${sport}.json`, offs);
}

// ---- 5. public betting splits (% of bets and % of money: moneyline, spread, total) ----
// Action Network's public scoreboard (JSON) and DraftKings Network's splits page (HTML). Both lists are kept; the page
// matches each game to them, Action Network first. Football looks a week ahead, everything else today and tomorrow.
async function getText(url) {
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(url, { headers: { ...UA, Accept: "text/html,application/json" }, signal: AbortSignal.timeout(25000) }); if (r.ok) return await r.text(); if (r.status < 500 && r.status !== 429) return null; } catch (_) { /* retry */ }
    await new Promise(r => setTimeout(r, 1500 * (i + 1)));
  }
  return null;
}
async function splits(sport) {
  const c = SPLITS[sport];
  if (!c || !due(`splits:${sport}`, 9)) return;
  JOBS[`splits:${sport}`] = new Date().toISOString();
  const ahead = c.ahead ? [0, 7] : [0, 1], an = [], dk = [], seen = new Set();
  for (const k of ahead) {
    const txt = await getText(anSplitsUrl(sport, ymd(new Date(Date.now() + k * 864e5))));
    let j = null; try { j = txt && JSON.parse(txt); } catch (_) { j = null; }
    for (const s of parseANSplits(j)) { const id = `${s.a.name}@${s.h.name}|${s.t}`; if (!seen.has(id)) { seen.add(id); an.push(s); } }
  }
  for (const eg of c.dk) for (const when of c.ahead ? ["n7days"] : ["today", "tomorrow"]) for (let page = 1; page <= 6; page++) {
    const html = await getText(dkSplitsUrl(eg, when, page));
    if (!html) break;
    dk.push(...parseDKSplits(html));
    if (!new RegExp(`tb_page=${page + 1}\\b`).test(html.replace(/&#0?38;|&amp;/g, "&"))) break;
  }
  const lo = Date.now() - 864e5, hi = Date.now() + 9 * 864e5, keep = s => !s.t || (Date.parse(s.t) > lo && Date.parse(s.t) < hi);
  const prev = read(`data/splits/${sport}.json`, { games: [] });
  const games = [...an.filter(keep), ...dk.filter(keep)];
  // a source that fails this run keeps its last good list for games that haven't started
  for (const src of ["Action Network", "DraftKings"]) if (!games.some(g => g.src === src)) games.push(...(prev.games || []).filter(g => g.src === src && g.t && Date.parse(g.t) > Date.now()));
  write(`data/splits/${sport}.json`, { sources: { "Action Network": an.length, DraftKings: dk.length }, games });
}

// ---- 5b. college hoops power index (BPI) for every team, once a day (the list route only has the top 25) ----
async function power(sport) {
  if (sport !== "CBB" && sport !== "CBBW") return;
  const file = `data/power/${sport}.json`, P = read(file, { day: "", teams: {} }), today = ymd(new Date());
  if (P.day === today && !FORCE_BACKFILL) return;
  const H = read(`data/history/${sport}.json`, { teams: {} }), y = startYearNow(sport);
  const ids = Object.entries(H.teams).filter(([, rows]) => rows.some(r => r[0] >= y - 1)).map(([id]) => id);
  const teams = {};
  await pool(ids, 4, async id => { const p = parsePower(await get(powerTeamUrl(sport, espnSeason(sport, y), id)))[id]; if (p) teams[id] = p; });
  if (Object.keys(teams).length) write(file, { day: today, teams });
}

// ---- 6. tennis + MMA: every match / fight on record, then ratings ----
const shard = (sport, y) => `data/matches/${sport}/${y}.json`;
function loadMatches(sport) { const dir = `data/matches/${sport}`, all = {}; if (!existsSync(dir)) return all; for (const f of readdirSync(dir)) Object.assign(all, read(`${dir}/${f}`, { m: {} }).m); return all; }
function saveMatches(sport, all) {
  const by = {};
  for (const [id, m] of Object.entries(all)) (by[m.date.slice(0, 4)] = by[m.date.slice(0, 4)] || {})[id] = m;
  for (const [y, m] of Object.entries(by)) write(shard(sport, y), { m });
}
const compact = m => ({ ...m, a: { id: m.a.id, name: m.a.name, ...(m.a.rec ? { rec: m.a.rec } : {}) }, b: { id: m.b.id, name: m.b.name, ...(m.b.rec ? { rec: m.b.rec } : {}) } });
async function tennis() {
  const all = loadMatches("Tennis"), meta = read("data/matches/Tennis.meta.json", { days: {} }), now = new Date();
  const days = [];
  const first = FORCE_BACKFILL || !Object.keys(meta.days).length ? new Date(Date.UTC(2015, 0, 1)) : new Date(now - 2 * 864e5);
  for (let t = first.getTime(); t <= now.getTime() + 864e5; t += (FORCE_BACKFILL || !Object.keys(meta.days).length ? 3 : 1) * 864e5) days.push(ymd(new Date(t)));
  for (const tour of ROUTES.Tennis.leagues) {
    const todo = days.filter(d => !meta.days[`${tour}:${d}`] || d >= ymd(new Date(now - 2 * 864e5)));
    await pool(todo, 4, async d => {
      const j = await get(scoreboardUrl("Tennis", tour, d));
      if (!j) return;
      for (const m of parseTennis(j, tour)) if (m.completed || !all[m.id]) all[m.id] = compact(m);
      meta.days[`${tour}:${d}`] = 1;
    });
  }
  saveMatches("Tennis", all); write("data/matches/Tennis.meta.json", meta);
  return all;
}
async function mma() {
  const all = loadMatches("MMA"), meta = read("data/matches/MMA.meta.json", { years: {}, events: {} }), yNow = new Date().getUTCFullYear();
  const years = FORCE_BACKFILL || !Object.keys(meta.years).length ? Array.from({ length: yNow - 1992 }, (_, i) => 1993 + i) : HOURLY ? [yNow] : [];
  for (const y of years) {
    const j = await get(scoreboardUrl("MMA", "ufc", String(y)));
    if (!j) continue;
    const dates = new Set((j.events || []).map(e => e.date && ymd(new Date(e.date))).filter(Boolean));
    for (const c of j.leagues?.[0]?.calendar || []) if (c?.startDate && c.startDate.slice(0, 4) === String(y)) dates.add(ymd(new Date(c.startDate)));
    const todo = [...dates].filter(d => !meta.events[d] || Number(d) >= Number(ymd(new Date(Date.now() - 10 * 864e5))));
    await pool(todo, 4, async d => {
      const jj = await get(scoreboardUrl("MMA", "ufc", d));
      if (!jj) return;
      for (const m of parseUFC(jj)) if (m.completed || !all[m.id]) all[m.id] = compact(m);
      meta.events[d] = 1;
    });
    meta.years[y] = 1;
  }
  // every other promotion ESPN lists: its cards from the last 10 days through the coming week, every run, so their
  // fighters build Elo history from here on (the UFC year calendar above is UFC-only)
  for (let k = -10; k <= 8; k++) {
    const d = ymd(new Date(Date.now() + k * 864e5));
    for (const lg of await BOARDS.leaguesOn("MMA", d)) {
      if (lg === "ufc") continue;
      const jj = await BOARDS.board("MMA", lg, d).catch(() => null);
      if (jj) for (const m of parseUFC(jj)) if (m.completed || !all[m.id]) all[m.id] = compact(m);
    }
  }
  saveMatches("MMA", all); write("data/matches/MMA.meta.json", meta);
  return all;
}
function ratings(sport, all) {
  const ms = Object.values(all), f = fitElo(ms, sport);
  const players = Object.fromEntries(Object.entries(f.R).map(([id, x]) => [id, [x.name, Math.round(x.r * 10) / 10, x.n, x.last.slice(0, 10)]]));
  write(`data/ratings/${sport}.json`, { fit: { scale: f.scale, initW: f.initW, matches: f.matches, train: f.train, test: f.test, cut: f.cut || null }, players });
}

// tennis player profiles (last 12 months: form, sets, games, tiebreaks) and head-to-head records, from every match on file
function profiles(all) {
  const { fields, players, h2h } = tennisProfiles(Object.values(all));
  write("data/tennis/players.json", { fields, players });
  const shards = Array.from({ length: 16 }, () => ({}));
  for (const [k, v] of Object.entries(h2h)) { const [a, b] = k.split("-"); shards[h2hShard(a, b)][k] = v; }
  shards.forEach((h, i) => write(`data/tennis/h2h-${i}.json`, { fields: ["winsLowId", "winsHighId", "lastDate", "lastEvent", "lastScoreLowIdFirst"], h2h: h }));
}

// ---- EA SPORTS FC player ratings (the ratings on ea.com), once a day: soccer lineups blend them with the stats ----
async function fifa() {
  if (!due("fifa", 20 * 60)) return;
  const url = off => `https://drop-api.ea.com/rating/ea-sports-fc?locale=en&limit=100&offset=${off}`;
  const first = await get(url(0));
  if (!first?.items?.length) return;
  const total = Math.min(first.totalItems || first.items.length, 30000), offs = [];
  for (let o = 100; o < total; o += 100) offs.push(o);
  const pages = [first, ...(await pool(offs, 4, o => get(url(o))))].filter(Boolean);
  const players = [];
  for (const pg of pages) for (const x of pg.items || []) {
    const name = x.commonName || [x.firstName, x.lastName].filter(Boolean).join(" ");
    players.push([x.id, name, x.firstName || "", x.lastName || "", x.team?.label || "", x.leagueName || "", x.overallRating, x.position?.shortLabel || "", x.nationality?.label || ""]);
  }
  if (players.length > 1000) { write("data/fifa/players.json", { source: "EA SPORTS FC ratings (ea.com)", fields: ["id", "name", "first", "last", "team", "league", "ovr", "pos", "nation"], players }); JOBS.fifa = new Date().toISOString(); }
}

// ---- Kalshi: an index of every open Kalshi sports market (data/kalshi/sports.json) ----
// The slip matches picks the scoreboards don't carry (Challenger / ITF tennis, set winners, doubles, props, futures)
// against this, then prices and buys them live on Kalshi. Hourly: every open event, to find the sports series. Every run:
// the series that hold single games / matches (they list and close all day); the season-long ones hourly.
const KALSHI_API = "https://external-api.kalshi.com/trade-api/v2";
async function kalshiIndex() {
  const metaP = "data/kalshi/series.json", meta = read(metaP, { fast: [], slow: [], at: "" });
  if (due("kalshi:series", 55) || !meta.fast.length) {
    const sports = new Map();
    let cursor = "", pages = 0;
    do {
      const j = await get(`${KALSHI_API}/events?status=open&limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
      if (!j) break;
      for (const e of j.events || []) if (e.category === "Sports" && !/^KXMVE/.test(e.series_ticker || "")) {
        const x = sports.get(e.series_ticker) || { fast: false };
        if (/\bvs\.?\b|\sat\s/i.test(e.title || "")) x.fast = true;
        sports.set(e.series_ticker, x);
      }
      cursor = j.cursor || ""; pages++;
    } while (cursor && pages < 400);
    if (sports.size) {
      meta.fast = [...sports].filter(([, x]) => x.fast).map(([k]) => k).sort();
      meta.slow = [...sports].filter(([, x]) => !x.fast).map(([k]) => k).sort();
      meta.at = new Date().toISOString();
      write(metaP, meta);
    }
    JOBS["kalshi:series"] = new Date().toISOString();
  }
  const pull = async series => {
    const evs = [];
    let cursor = "", pages = 0;
    do {
      const j = await get(`${KALSHI_API}/events?series_ticker=${encodeURIComponent(series)}&status=open&with_nested_markets=true&limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
      if (!j) break;
      for (const e of j.events || []) {
        const ms = (e.markets || []).filter(m => !m.status || m.status === "active" || m.status === "open").map(m => [m.ticker, m.yes_sub_title || m.subtitle || "", m.close_time || m.expected_expiration_time || null]);
        if (ms.length) evs.push([e.event_ticker, series, e.title || "", e.sub_title || "", e.strike_date || null, ms]);
      }
      cursor = j.cursor || ""; pages++;
    } while (cursor && pages < 10);
    return evs;
  };
  const slowP = "data/kalshi/slow.json", slow = read(slowP, { ev: [] });
  if (due("kalshi:slow", 55) || !slow.ev.length) { slow.ev = (await pool(meta.slow, 6, pull)).flat(); write(slowP, slow); JOBS["kalshi:slow"] = new Date().toISOString(); }
  const fast = (await pool(meta.fast, 6, pull)).flat();
  const ev = [...fast, ...slow.ev];
  if (ev.length) write("data/kalshi/sports.json", { series: meta.fast.length + meta.slow.length, markets: ev.reduce((a, e) => a + e[5].length, 0), ev });
}


// ---- 7. matchups: every team's season stats, ranked across the league (twice a day, one sport per run) ----
// The rundown lines one side's offense up against the other's defense unit by unit (src/matchups.js). Display only.
async function matchups(sport) {
  const league = ROUTES[sport].leagues[0], H = read(`data/history/${sport}.json`, { teams: {} });
  const rows = Object.entries(H.teams || {});
  if (!rows.length) return false;
  const maxY = Math.max(...rows.flatMap(([, r]) => r.map(x => x[0])));
  const lastRow = (r, lg) => r.filter(x => x[0] === maxY && (!lg || x[5] === lg)).pop();
  // what opponents did against each team, from every finished game's box score in the archive (this season's games)
  const gdir = `data/games/${sport}`, from = `${startYearNow(sport)}-07-01`;
  const days = existsSync(gdir) ? readdirSync(gdir).filter(f => f.endsWith(".json") && f >= from).sort() : [];
  const games = days.flatMap(f => Object.values(read(`${gdir}/${f}`, { games: {} }).games || {}));
  const allowed = allowedFromGames(sport, games), boxNote = days.length ? { games: games.length, since: days[0].slice(0, 10) } : null;
  const fetchAll = async (lg, list) => {
    const probe = await get(seasonUrl(sport, lg, list[0][0]));
    const season = probe?.season ? { year: probe.season.year, type: probe.season.type, name: probe.season.displayName || probe.season.name } : { year: espnSeason(sport, startYearNow(sport)), type: 2 };
    const entries = await pool(list, 6, async ([id, r]) => ({ id, j: await get(statsUrl(sport, lg, id, season)), row: lastRow(r, MU_FAMILY[sport] === "soccer" ? lg : null) }));
    return { season, ...(boxNote ? { box: boxNote } : {}), ...buildLeague(sport, entries, allowed) };
  };
  let out;
  if (sport === "Soccer") {
    const leagues = {};
    for (const lg of MU_SOCCER) {
      const list = rows.filter(([, r]) => lastRow(r, lg));
      if (list.length >= 6) { const L = await fetchAll(lg, list); if (Object.keys(L.teams).length >= 6) leagues[lg] = L; }
    }
    if (!Object.keys(leagues).length) return false;
    out = { leagues };
  } else {
    const list = rows.filter(([, r]) => lastRow(r));
    const L = await fetchAll(league, list);
    if (Object.keys(L.teams).length < Math.min(6, list.length)) return false;
    out = L;
  }
  write(`data/matchups/${sport}.json`, out);
  return true;
}
async function matchupsDue() {
  for (const s of sports) {
    if (!MU_FAMILY[s] || !due(`matchups2:${s}`, 720)) continue;
    const ok = await matchups(s);
    JOBS[`matchups2:${s}`] = new Date(ok ? Date.now() : Date.now() - 600 * 60e3).toISOString();   // a failed pull tries again in about 2 hours
    console.log(`matchups ${s}: ${ok ? "written" : "no data"} (${calls} requests so far)`);
    if (!process.argv.includes("--all") && !FORCE_BACKFILL) break;   // one sport per run keeps every run short
  }
}


// ---- 8. game-time weather: the National Weather Service for every outdoor US game in the next 7 days ----
// ESPN's scoreboard has a temperature and a word (no wind). The NWS forecast for the venue's grid over the hours the
// game is played: wind (and gusts), temperature, chance and amount of rain or snow, alerts; a game under way gets the
// nearest station's latest observation. Every half hour (src/weather.js).
const NWS_UA = { "User-Agent": "(bobbys-boardroom, github.com/BobbyPalms/bobbys-boardroom)", Accept: "application/geo+json" };
async function nwsGet(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try { calls++; const r = await fetch(url, { headers: NWS_UA }); if (r.ok) return await r.json(); if (r.status === 404 || r.status === 400) return null; }
    catch (_) { /* blip */ }
    await sleep(800 * (i + 1));
  }
  fails++; return null;
}
async function placeVenue(v) {
  for (const q of geoQueries(v)) {
    await sleep(1100);                                   // OpenStreetMap's geocoder: one request a second
    let hit = null;
    try { calls++; const r = await fetch(nominatimUrl(q), { headers: { "User-Agent": NWS_UA["User-Agent"], Accept: "application/json" } }); hit = r.ok ? (await r.json())[0] : null; } catch (_) { hit = null; }
    if (!hit?.lat) continue;
    const lat = Math.round(+hit.lat * 1e4) / 1e4, lon = Math.round(+hit.lon * 1e4) / 1e4, pt = parsePoint(await nwsGet(`${NWS}/points/${lat},${lon}`));
    if (pt) return { name: v.name, city: v.city, state: v.state, lat, lon, q, pt };
  }
  return null;
}
async function weatherJob(sport) {
  if (!WEATHER_SPORTS.includes(sport) || !due(`weather:${sport}`, 30)) return;
  JOBS[`weather:${sport}`] = new Date().toISOString();
  const V = read("data/weather/venues.json", { v: {}, miss: {} });
  const days = Array.from({ length: 8 }, (_, k) => ymd(new Date(Date.now() + (k - 1) * 864e5)));
  const jobs = [];
  for (const d of days) for (const league of await BOARDS.leaguesOn(sport, d).catch(() => [])) jobs.push([league, d]);
  const boards = await pool(jobs, 6, ([league, d]) => BOARDS.board(sport, league, d).catch(() => null));
  const lo = Date.now() - 5 * 3600e3, hi = Date.now() + 7 * 864e5, games = new Map();
  for (const j of boards) for (const g of outdoorGames(j)) if (g.state !== "post" && Date.parse(g.date) > lo && Date.parse(g.date) < hi) games.set(g.id, g);
  // place new venues (at most 25 a run; a venue that can't be placed is retried after a day)
  let placed = 0;
  for (const g of games.values()) {
    const id = g.venue.id;
    if (V.v[id] || placed >= 25 || (V.miss[id] && Date.now() - V.miss[id] < 864e5)) continue;
    placed++;
    const p = await placeVenue(g.venue);
    if (p) { V.v[id] = p; delete V.miss[id]; } else V.miss[id] = Date.now();
  }
  // one forecast per grid square; alerts per venue; the latest observation only for games under way
  const hourly = {}, grid = {}, alerts = {}, obs = {}, once = (m, k, f) => (m[k] = m[k] || f());
  const out = {};
  await pool([...games.values()].filter(g => V.v[g.venue.id]), 4, async g => {
    const v = V.v[g.venue.id], key = `${v.pt.office}/${v.pt.x},${v.pt.y}`, win = gameWindow(g.date, GAME_HOURS[sport] || 3);
    const [h, gr, al] = await Promise.all([once(hourly, key, () => nwsGet(v.pt.hourly)), once(grid, key, () => nwsGet(v.pt.grid)), once(alerts, g.venue.id, () => nwsGet(`${NWS}/alerts/active?point=${v.lat},${v.lon}`))]);
    let ob = null;
    if (g.state === "in") {
      if (!v.station) { const st = await nwsGet(v.pt.stations); v.station = st?.features?.[0]?.properties?.stationIdentifier || null; }
      if (v.station) ob = obsOf(await once(obs, v.station, () => nwsGet(`${NWS}/stations/${v.station}/observations/latest`)));
    }
    const live = g.state === "in", w = gameWeather({ hourly: hourlyFor(h, live ? [Date.now(), Math.max(Date.now() + 3600e3, win[1])] : win), grid: gridFor(gr, live ? [Date.now(), Math.max(Date.now() + 3600e3, win[1])] : win), alerts: alertsFor(al), obs: ob, live });
    if (w) out[g.id] = { ...w, venue: v.name, office: v.pt.office, at: g.date, updated: new Date().toISOString() };
  });
  write("data/weather/venues.json", V);
  write(`data/weather/${sport}.json`, { games: out, venues: Object.keys(V.v).length });
  console.log(`weather ${sport}: ${Object.keys(out).length} of ${games.size} outdoor US games (${placed} venues placed this run)`);
}


// ---- 9. sportsbook odds: The Odds API (every US book), paced to the plan's credits ----
// The key comes only from the environment (GitHub secret ODDS_API_KEY), goes only in a request header, and is never
// written anywhere. Each sport is pulled when it's due: the credits left are spread over the days left in the month
// (src/odds.js pace); a sport with nothing on its board in the next few days costs nothing (the events list is free).
async function oddsJob() {
  const apiKey = process.env.ODDS_API_KEY;
  const M = read("data/odds/meta.json", { last: {}, remaining: null, used: null, active: [], activeAt: null, error: null });
  if (!apiKey) { M.error = "no key: add the ODDS_API_KEY secret in GitHub"; write("data/odds/meta.json", M); console.log("odds: ODDS_API_KEY not set, skipped"); return; }
  const H = oddsHeaders(apiKey), now = () => new Date().toISOString();
  let lastCall = 0;
  const oget = async url => {
    const wait = 1500 - (Date.now() - lastCall); if (wait > 0) await sleep(wait);   // the API rate-limits bursts (429)
    lastCall = Date.now(); calls++;
    try {
      const r = await fetch(url, { headers: H });
      const rem = r.headers.get("x-requests-remaining"), used = r.headers.get("x-requests-used");
      if (rem != null && rem !== "") { M.remaining = Number(rem); M.used = Number(used); M.at = now(); }
      if (r.status === 401) { M.error = "The Odds API rejected the key (401)"; return null; }
      if (r.status === 429) { M.error = "rate limited (429)"; return null; }
      if (!r.ok) { fails++; return null; }
      M.error = null;
      return await r.json();
    } catch (_) { fails++; return null; }
  };
  if (!M.activeAt || Date.now() - Date.parse(M.activeAt) > 6 * 3600e3) {
    const list = await oget(sportsUrl());
    if (Array.isArray(list)) { M.active = list.filter(x => x.active).map(x => x.key); M.activeAt = now(); }
    else if (M.error) { write("data/odds/meta.json", M); console.log(`odds: ${M.error}`); return; }
  }
  // v7: Pinnacle is pulled only for sports with a moneyline price gap on a game starting within 75 minutes (mlGapSoon),
  // at most every 40 minutes a sport, inside a daily budget of the credits left spread over the days left in the month
  const isActive = k => !M.active.length || M.active.includes(k);
  const want = new Map();                                // "sport|key" -> markets with a gap (h2h, spreads, totals)
  for (const sp of sports.filter(x => ODDS_KEYS[x])) for (const g of Object.values(read(`data/odds/${sp}.json`, { games: {} }).games || {})) {
    const k = oddsKeyFor(sp, g.league), mk = k && isActive(k) ? gapMarketsSoon(g) : [];
    if (mk.length) { const id = `${sp}|${k}`; want.set(id, new Set([...(want.get(id) || []), ...mk])); }
  }
  const keys = [...want].map(([x, mk]) => [...x.split("|"), ["h2h", "spreads", "totals"].filter(m => mk.has(m))]);
  const { callsPerDay } = pace({ remaining: M.remaining ?? 500, nKeys: 1 }), today = now().slice(0, 10);
  if (M.day?.d !== today) M.day = { d: today, n: 0 };
  const cap = Math.max(4, Math.floor((callsPerDay || 0) * 1.5));
  M.pace = { mode: "targeted", wanted: keys.length, todayCalls: M.day.n, dailyCap: cap };
  const minutes = 40;
  const got = {};                                         // sport -> parsed events pulled this run
  let pulled = 0;
  for (const [sp, k, mk] of keys) {
    if (Date.now() - Date.parse(M.last[k] || 0) < minutes * 60e3) continue;
    if (M.remaining != null && M.remaining < 30 + mk.length) break;
    if (M.day.n + mk.length > cap) continue;
    M.last[k] = now(); M.day.n += mk.length;                // credits: one per market pulled
    const odds = await oget(oddsUrl(k, mk));
    if (!Array.isArray(odds)) { if (M.error) break; continue; }
    pulled++;
    (got[sp] = got[sp] || []).push(...odds.map(parseEvent).filter(e => Object.keys(e.books).length));
  }
  for (const [sp, events] of Object.entries(got)) await storeOdds(sp, events, new Set(["pinnacle"]), "Pinnacle (The Odds API)");
  write("data/odds/meta.json", M);
  console.log(`odds: Pinnacle for ${pulled} of ${keys.length} sports with a price gap starting soon, ${M.day.n}/${cap} calls today, ${M.remaining ?? "?"} credits left${M.error ? ` (${M.error})` : ""}`);
}

// match book events to ESPN's games (the boards for the coming week) and merge them into data/odds/<SPORT>.json. `mine` is
// the set of book keys this source owns: its fresh prices replace its old ones, and the other source's books stay.
async function storeOdds(sp, events, mine, label, opts = {}) {
  const days = Array.from({ length: 8 }, (_, i) => ymd(new Date(Date.now() + (i - 1) * 864e5)));
  const jobs = [];
  for (const d of days) for (const league of await BOARDS.leaguesOn(sp, d).catch(() => [])) jobs.push([league, d]);
  const boards = await pool(jobs, 6, ([league, d]) => BOARDS.board(sp, league, d).catch(() => null));
  const games = [];
  const lg = {};
  // tennis: ESPN's matches (player a is stored as away, b as home, as the tracker logs them)
  const rows = (j, league) => (sp === "Tennis" ? parseTennis(j, league).filter(m => m.state === "pre").map(m => ({ id: m.id, date: m.date, home: { name: m.b.name }, away: { name: m.a.name } })) : parseScoreboard(j, sp, { league }));
  boards.forEach((j, i) => { if (j) for (const g of rows(j, jobs[i][0])) { games.push({ id: g.id, date: g.date, home: { name: g.home.name }, away: { name: g.away.name } }); lg[g.id] = jobs[i][0]; } });
  const match = matchEvents(events, games, { strict: sp === "Tennis" }), F = read(`data/odds/${sp}.json`, { games: {} }), keep = {}, at = new Date().toISOString();
  for (const [id, g] of Object.entries(F.games || {})) if (Date.parse(g.t) > Date.now() - 6 * 3600e3) keep[id] = g;
  for (const [id, m] of Object.entries(match)) {
    if (opts.skip && keep[id] && opts.skip(keep[id])) continue;     // another source already prices this game well
    const fl = storeEvent(m.e, m.swapped).books;            // this source's books, flipped to ESPN's home/away
    const books = { ...keepOthers(keep[id]?.books, mine), ...Object.fromEntries(Object.entries(fl).map(([k, b]) => [k, { ...b, at: b.at || at }])) };
    // Dec 16: when each book last changed each price (the feeds don't say), so a book that hasn't moved while the market
    // did can be told from a fresh one (odds.js priceTrust)
    const prevB = keep[id]?.books || {};
    for (const [k, b] of Object.entries(books)) {
      const p = prevB[k], chg = {};
      for (const mk of ["ml", "sp", "tot"]) if (b[mk]) chg[mk] = p?.[mk] && JSON.stringify(p[mk]) === JSON.stringify(b[mk]) ? (p.chg?.[mk] || p.at || b.at || at) : (b.at || at);
      books[k] = { ...b, chg };
    }
    const y = storeEvent({ oid: m.e.oid, t: m.e.t, books }, false), c = y.cons || {};
    // the opening line: Action Network's "Open" book, else the books' consensus the first time we saw the game
    const op = m.e.open ? (m.swapped ? { awaySpread: m.e.open.awaySpread != null ? -m.e.open.awaySpread : null, total: m.e.open.total, homeML: m.e.open.awayML, awayML: m.e.open.homeML } : m.e.open) : null;
    // the books' fair moneyline over time (for news alerts: did the books move after a key injury?), when it changes
    const hist = (keep[id]?.hist || []).slice(-95), fc = consensus(freshBooks(books, bookFreshMs()), { maxAge: bookFreshMs() })?.fair?.ml, last = hist[hist.length - 1];
    if (fc) { const e = [at, +fc.home.toFixed(3), +fc.away.toFixed(3), fc.draw != null ? +fc.draw.toFixed(3) : null]; if (!last || Math.abs(last[1] - e[1]) >= 0.005 || Math.abs(last[2] - e[2]) >= 0.005 || Date.parse(at) - Date.parse(last[0]) >= 30 * 60e3) hist.push(e); }
    keep[id] = { ...y, hist, league: lg[id] || keep[id]?.league || null, open: keep[id]?.open || op || { awaySpread: c.awaySpread ?? null, total: c.total ?? null, homeML: c.homeML ?? null, awayML: c.awayML ?? null }, at };
  }
  write(`data/odds/${sp}.json`, { games: keep });
  console.log(`odds ${sp} (${label}): ${Object.keys(match).length} of ${events.length} events matched to ESPN games (${Object.keys(keep).length} on file)`);
  return Object.keys(match).length;
}

// The books' live prices for games in progress (Dec 14: live practice is measured against these, never Kalshi): matched
// to ESPN's games in progress and rewritten every run, so nothing older than this run's pull is ever kept.
async function storeLive(sp, events) {
  const today = ymd(new Date()), games = [];
  for (const league of await BOARDS.leaguesOn(sp, today).catch(() => [])) {
    const j = await BOARDS.board(sp, league, today).catch(() => null); if (!j) continue;
    if (sp === "Tennis") for (const m of parseTennis(j, league).filter(m => m.state === "in")) games.push({ id: m.id, date: m.date, home: { name: m.b.name }, away: { name: m.a.name } });
    else for (const g of parseScoreboard(j, sp, { league }).filter(g => g.state === "in")) games.push({ id: g.id, date: g.date, home: { name: g.home.name }, away: { name: g.away.name } });
  }
  const at = new Date().toISOString(), out = {}, match = events.length && games.length ? matchEvents(events, games, { strict: sp === "Tennis" }) : {};
  for (const [id, m] of Object.entries(match)) { const e = storeEvent(m.e, m.swapped); out[id] = { at, home: m.swapped ? m.e.away : m.e.home, away: m.swapped ? m.e.home : m.e.away, books: e.books }; }
  mkdirSync("data/odds/live", { recursive: true });
  write(`data/odds/live/${sp}.json`, { at, games: out });
  if (events.length) console.log(`live odds ${sp}: ${Object.keys(out).length} of ${events.length} games in progress matched (${games.length} on ESPN)`);
}

// ---- 9b. every US sportsbook, free, every run (Action Network): today's games each run, tomorrow's every 30 minutes,
// football's week every 30 minutes. One failed pull keeps the books on file (they age out of "fresh" on their own).
async function anJob() {
  const T = read("data/odds/an.json", { last: {}, sports: {} }), stamp = new Date().toISOString();
  for (const sp of sports.filter(x => AN_LEAGUE[x])) {
    const etYmd = t => new Date(t).toLocaleDateString("en-CA", { timeZone: "America/New_York" }).replace(/-/g, "");
    const week = sp === "NFL" || sp === "CFB", today = etYmd(Date.now()), tomorrow = etYmd(Date.now() + 864e5);
    const pulls = week ? [null] : [today, tomorrow];
    const events = [], live = []; let liveOk = false;
    for (const d of pulls) {
      const k = `${sp}|${d || "week"}`, slow = week || d === tomorrow;
      if (slow && Date.now() - Date.parse(T.last[k] || 0) < 30 * 60e3) continue;
      await sleep(400); calls++;
      const txt = await getText(anBooksUrl(sp, d));
      let j = null; try { j = txt && JSON.parse(txt); } catch (_) { j = null; }
      if (!j) { fails++; continue; }
      T.last[k] = stamp;
      events.push(...parseANBoard(j, stamp));
      if (d === today || week) { live.push(...parseANLiveBoard(j, stamp)); liveOk = true; }
    }
    if (liveOk) await storeLive(sp, live).catch(e => console.log(`live odds ${sp}: ${e.message}`));
    if (!events.length) continue;
    const n = await storeOdds(sp, events, AN_KEYS, "Action Network");
    T.sports[sp] = { at: stamp, events: events.length, matched: n, books: Math.round(events.reduce((t, e) => t + Object.keys(e.books).length, 0) / events.length * 10) / 10 };
  }
  write("data/odds/an.json", T);
}

// ---- 9c. soccer's other leagues (BeSoccer's public match pages: five US books' 1X2). Today's and tomorrow's match lists
// every 2 hours; each match page once to learn its kickoff, then only within 4 hours of kickoff, at most every 30 minutes,
// at most 30 pages a run. A game Action Network already prices (4+ fresh books) is left to it. A refusal or bot check stops the job
// for 24 hours: it is never worked around.
async function besoccerJob() {
  if (!sports.includes("Soccer")) return;
  const S = read("data/odds/besoccer.json", { list: {}, games: {}, blockedUntil: null, last: null }), nowMs = Date.now(), stamp = new Date().toISOString();
  if (S.blockedUntil && nowMs < Date.parse(S.blockedUntil)) { console.log(`besoccer: waiting out a bot check until ${S.blockedUntil}`); return; }
  const get = async url => { calls++; try { const r = await fetch(url, { headers: { ...UA, Accept: "text/html" }, signal: AbortSignal.timeout(25000) }); return { status: r.status, html: r.ok ? await r.text() : "" }; } catch (e) { fails++; return { status: 0, html: "" }; } };
  const block = why => { S.blockedUntil = new Date(nowMs + 24 * 3600e3).toISOString(); S.blockedWhy = why; write("data/odds/besoccer.json", S); console.log(`besoccer: ${why}; paused 24 hours`); };
  const etDash = t => new Date(t).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  for (const d of [etDash(nowMs), etDash(nowMs + 864e5)]) {
    if (nowMs - Date.parse(S.list[d]?.at || 0) < 2 * 3600e3) continue;
    await sleep(1500);
    const r = await get(bsDayUrl(d));
    if (bsBlocked(r.status, r.html)) return block(`match list answered ${r.status || "no response"}${/Client Challenge/i.test(r.html) ? " (bot check)" : ""}`);
    S.list[d] = { at: stamp, paths: bsMatchPaths(r.html) };
  }
  for (const d of Object.keys(S.list)) if (d < etDash(nowMs - 864e5)) delete S.list[d];
  for (const [k, g] of Object.entries(S.games)) if (Date.parse(g.t) < nowMs - 6 * 3600e3) delete S.games[k];
  const AN = read("data/odds/Soccer.json", { games: {} }).games || {};
  const anFresh = g => Object.values(g.books || {}).filter(b => b.src === "an" && nowMs - Date.parse(b.at || b.u || 0) < bookFreshMs()).length >= 4;
  const paths = [...new Set(Object.values(S.list).flatMap(x => x.paths || []))];
  const want = paths.filter(p => {
    const g = S.games[p]; if (!g) return true;                                    // kickoff not known yet
    const t = Date.parse(g.t); if (!(t > nowMs && t - nowMs <= 4 * 3600e3)) return false;
    return nowMs - Date.parse(g.at || 0) >= 30 * 60e3;
  }).slice(0, 30);
  let got = 0;
  for (const p of want) {
    await sleep(1500);
    const r = await get(bsMatchUrl(p));
    if (r.status === 403 || r.status === 429 || /<title>\s*Client Challenge/i.test(r.html)) return block(`match page answered ${r.status}${/Client Challenge/i.test(r.html) ? " (bot check)" : ""}`);
    const e = r.status === 200 ? parseBsMatch(r.html, p, stamp) : null;
    if (!e) continue;
    S.games[p] = { t: e.t, home: e.home, away: e.away, at: stamp, books: e.books, league: e.league, status: e.status }; got++;
  }
  S.last = stamp; S.blockedUntil = null; S.blockedWhy = null;
  write("data/odds/besoccer.json", S);
  // into the odds file: games starting in the next 4 hours with 3+ books, unless Action Network already has them
  const events = Object.entries(S.games).filter(([, g]) => g.status === "scheduled" && Date.parse(g.t) > nowMs && Date.parse(g.t) - nowMs <= 4 * 3600e3 && Object.keys(g.books || {}).length >= 3)
    .map(([p, g]) => ({ oid: `bs${(p.match(/(\d+)$/) || [])[1]}`, t: g.t, home: g.home, away: g.away, books: g.books }));
  console.log(`besoccer: ${paths.length} matches listed, ${got} pages read, ${events.length} priced games starting within 4 hours`);
  if (events.length) await storeOdds("Soccer", events, BS_KEYS, "BeSoccer", { skip: g => anFresh(g) });
}


// ---- 10. injury news: ESPN's league injury reports, every run; what changed since the last run ----
// A flip (questionable -> out, out -> back...) is kept for 3 days with when it was reported. Key players (a starting
// QB, a goalie, a starting pitcher, or anyone rated 74+ on his season) are marked: those are the flips that move lines.
const NEWS_SPORTS = ["NFL", "NBA", "NHL", "MLB", "WNBA", "CFB"];
const RPOS = p => (/^QB$/.test(p) ? "QB" : /^(RB|FB)$/.test(p) ? "RB" : /^WR$/.test(p) ? "WR" : /^TE$/.test(p) ? "TE" : /^(PK|K)$/.test(p) ? "K" : /^P$/.test(p) ? "P" : /^(OT|OG|C|G|T|OL|LS)$/.test(p) ? "OL" : p);
async function newsJob() {
  let F = read("data/news/injuries.json", { snap: {}, flips: [] }), at = new Date().toISOString();
  if (F.v !== 2) F = { v: 2, snap: {}, flips: [] };          // v2: full-list handling (the old flips were mostly list churn)
  let nNew = 0;
  for (const sp of sports.filter(x => NEWS_SPORTS.includes(x))) {
    const league = ROUTES[sp].leagues[0], j = await get(`https://site.api.espn.com/apis/site/v2/sports/${ROUTES[sp].sport}/${league}/injuries`);
    if (!j?.injuries) continue;
    const { snap, flips } = diffInjuries(F.snap[sp] || null, parseInjuries(j), at);
    F.snap[sp] = snap;
    for (const f of flips) {
      // how much the player matters: his season rating (and the positions that always matter)
      let r = null;
      if (f.pid && /^\d+$/.test(f.pid) && severity(f.to) !== severity(f.from)) {
        const pos = sp === "NFL" || sp === "CFB" ? RPOS(f.pos) : sp === "MLB" && /P$/.test(f.pos) ? "SP" : sp === "NHL" && f.pos === "G" ? "G" : "";
        r = pos === "OL" ? null : playerRating(await get(athleteSeasonUrl(sp, league, espnSeason(sp, startYearNow(sp)), f.pid)), sp, pos);
      }
      const key = /^QB$/.test(f.pos) && (sp === "NFL" || sp === "CFB") || (sp === "NHL" && f.pos === "G") || (sp === "MLB" && /^SP$/.test(f.pos)) || (r?.rating ?? 0) >= 74;
      F.flips.push({ sport: sp, ...f, rating: r?.rating ?? null, why: r?.why || null, key });
      nNew++;
    }
  }
  const cut = Date.now() - 3 * 864e5;
  F.flips = F.flips.filter(f => Date.parse(f.at) > cut).slice(-400);
  write("data/news/injuries.json", F);
  console.log(`news: ${nNew} injury status flips this run (${F.flips.length} in the last 3 days)`);
}

if (!ONLY.length || ONLY.includes("Soccer")) { try { await fifa(); } catch (e) { console.error("fifa", e); fails++; } }
if (!ONLY.length || ONLY.includes("Kalshi")) { try { await kalshiIndex(); console.log(`Kalshi index: done (${calls} requests so far)`); } catch (e) { console.error("kalshi", e); fails++; } }
for (const s of sports) {
  try {
    if (TEAM_SPORTS.includes(s)) { if (HOURLY || !existsSync(`data/history/${s}.json`)) await history(s); await live(s); await splits(s); await power(s); }
    else if (s === "Tennis") { const all = await tennis(); ratings("Tennis", all); profiles(all); }
    else if (s === "MMA") ratings("MMA", await mma());
  } catch (e) { console.error(s, e); fails++; }
  console.log(`${s}: done (${calls} requests so far)`);
}
try { await matchupsDue(); } catch (e) { console.error("matchups", e); fails++; }
for (const s of sports.filter(x => WEATHER_SPORTS.includes(x))) { try { await weatherJob(s); } catch (e) { console.error("weather", s, e); fails++; } }
try { await newsJob(); } catch (e) { console.error("news", e); fails++; }
try { await anJob(); } catch (e) { console.error("action network", String(e?.message || e)); fails++; }
try { await besoccerJob(); } catch (e) { console.error("besoccer", String(e?.message || e)); fails++; }
try { await oddsJob(); } catch (e) { console.error("odds", String(e?.message || e).replace(/[0-9a-f]{24,}/gi, "[key]")); fails++; }
if (HOURLY) JOBS.hourly = new Date().toISOString();
mkdirSync("data/meta", { recursive: true }); writeFileSync("data/meta/jobs.json", JSON.stringify(JOBS));
console.log(`requests ${calls}, failed ${fails}`);
