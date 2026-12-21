// Background results tracker, run by the GitHub data job after the data update. Nobody has to open the site.
//   1. prices every game on today's board with the same engine the site uses, and logs it before it starts
//      (each run re-logs it, so the record kept is the last one before first pitch / tip-off / kick-off),
//   2. grades every started game from the final score on the scoreboard route,
//   3. learns from every graded game and writes data/learned.json, which the site reads on load.
// Records live in data/track/<SPORT>/<YYYY-MM>.json (past months stop changing, so the daily commit stays small).
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync, unlinkSync } from "fs";
import { join } from "path";
import { parseFinal, finalRundown, algoReview, archiveGame, boardFinal } from "../src/postgame.js";
import { ROUTES, SITE, summaryUrl, fieldBoard, liveBoard, leagueName, pool, ymd } from "../src/routes.js";
import { LOG_SPORTS, logSeries, groupMarkets, logSnap, logFile } from "../src/kalshilog.js";
import { consensus, freshBooks } from "../src/odds.js";
import { newsCheck, bookGaps, newsBooks, newsSide, gradeNews, newsStats } from "../src/alerts.js";
import { compilePractice } from "../src/practice.js";
import { applySettings, provenOf, bookFreshMs } from "../src/v7.js";

const ROOT = process.cwd(), LOCAL = "https://data.local/";
// engine settings the owner set in the hub (the data job copies them to data/settings.json); missing or unreadable = the defaults
const SETTINGS = (() => { try { return JSON.parse(readFileSync(join(ROOT, "data", "settings.json"), "utf8")); } catch (_) { return null; } })();
applySettings(SETTINGS);
const UA = { "User-Agent": "bobbys-boardroom-data-job/1.0", Accept: "application/json" };

// ---- the engine runs here as it does in the browser: storage in memory, data/ read from disk ----
const mem = new Map();
globalThis.localStorage = {
  getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: k => { mem.delete(k); },
  key: i => [...mem.keys()][i] ?? null, get length() { return mem.size; }, clear: () => mem.clear(),
};
globalThis.location = { protocol: "https:", href: LOCAL };
const netFetch = globalThis.fetch;
let calls = 0, fails = 0;
globalThis.fetch = async (url, opts = {}) => {
  const s = String(url);
  if (s.startsWith(LOCAL)) {
    const p = join(ROOT, decodeURIComponent(s.slice(LOCAL.length).split("?")[0]));
    return existsSync(p) ? new Response(readFileSync(p), { status: 200, headers: { "content-type": "application/json" } }) : new Response("", { status: 404 });
  }
  calls++;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await netFetch(url, { ...opts, headers: { ...UA, ...(opts.headers || {}) }, signal: AbortSignal.timeout(20000) });
      if (r.status < 500 && r.status !== 429) return r;
    } catch (_) { /* retry */ }
    await new Promise(r => setTimeout(r, 1500 * (i + 1)));
  }
  fails++;
  return new Response("", { status: 503 });
};

const out = join(ROOT, ".cache", "engine.mjs");
mkdirSync(join(ROOT, ".cache"), { recursive: true });
await build({ entryPoints: [join(ROOT, "src/boardroom.jsx")], bundle: true, platform: "node", format: "esm", outfile: out, jsx: "automatic",
  loader: { ".jsx": "jsx" }, define: { "process.env.NODE_ENV": '"production"', __BUILD__: '"tracker"' }, logLevel: "warning" });
const { tracker: T } = await import(out + "?t=" + Date.now());
T.applySettings(SETTINGS);                                  // the bundle carries its own copy of src/v7.js

// ---- load every record on file ----
const DIR = join(ROOT, "data", "track"), games = {};
const files = {};
// ESPN once handed out a placeholder date (1993-01-31) for a few games: anything dated before 2020 is not a real game
// on this site, so its records and archive files are dropped (and stay dropped if an old copy is restored)
const BOGUS = day => !/^20[2-9]\d-/.test(String(day || ""));
let dropped = 0;
for (const base of [join(ROOT, "data", "track"), join(ROOT, "data", "games")]) if (existsSync(base)) for (const sp of readdirSync(base)) for (const f of readdirSync(join(base, sp))) {
  if (f.endsWith(".json") && BOGUS(f)) { unlinkSync(join(base, sp, f)); dropped++; }
}
if (dropped) console.log(`removed ${dropped} files dated before 2020`);
if (existsSync(DIR)) for (const sp of readdirSync(DIR)) for (const f of readdirSync(join(DIR, sp))) {
  if (!f.endsWith(".json")) continue;
  const rel = `${sp}/${f}`, txt = readFileSync(join(DIR, sp, f), "utf8");
  files[rel] = txt;
  try { Object.assign(games, JSON.parse(txt).games || {}); } catch (_) { console.log("unreadable", rel); }
}
for (const [k, g] of Object.entries(games)) if (BOGUS(g?.day)) delete games[k];
localStorage.setItem(T.TRACK_LS, JSON.stringify({ v: 1, games, learnOn: true }));
const regraded = T.regradeDraws();                                 // three-way moneylines: a draw loses (once mis-graded as a push)
if (regraded) console.log(`re-graded ${regraded} soccer moneyline plays where the game was drawn`);
const before = Object.keys(T.trackLoad().games).length;
T.refreshLearned();                                         // price today's board with what has been learned so far

// ---- 0. Kalshi prices: every open game, spread and total market in the series our sports trade on ----
// Display only (Dec 14): the engine prices every bet at the best book and never reads Kalshi as a technique; the prices are
// attached to the games for the page, and every logged game's snapshot goes into the price log below (kept forever,
// committed with the tracker's records).
const KALSHI_API = "https://external-api.kalshi.com/trade-api/v2";
let kalshiMarkets = 0;
try {
  const series = [...new Set(LOG_SPORTS.flatMap(sp => logSeries(sp)))];
  const pages = await pool(series, 6, async ser => {
    const out = []; let cursor = "", n = 0;
    do {
      const r = await fetch(`${KALSHI_API}/markets?series_ticker=${encodeURIComponent(ser)}&status=open&limit=1000${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
      const j = r.ok ? await r.json().catch(() => null) : null;
      if (!j) break;
      for (const m of j.markets || []) out.push({ ...m, series_ticker: m.series_ticker || ser });
      cursor = j.cursor || ""; n++;
    } while (cursor && n < 6);
    return out;
  });
  const all = pages.flat(); kalshiMarkets = all.length;
  if (all.length) T.setKalshiBook(groupMarkets(all));
} catch (e) { console.log("kalshi prices:", String(e.message || e).slice(0, 120)); }
// every game priced off fresh books this run (not only the ones Kalshi lists); `kal` is Kalshi's snapshot when it has one (display)
const priced = [];

// ---- 1. log today's board ----
const logged = {}, livePrac = {};
for (const sp of T.SPORT_KEYS) {
  if (T.isField(sp)) continue;                              // golf / racing: leaderboards only, nothing priced
  try {
    if (T.isIndiv(sp)) { const r = await T.fetchIndiv(sp); T.trackIndiv(r); logged[sp] = r.list.filter(m => m.known).length; continue; }
    const data = await T.fetchSlate(sp, { all: true, live: true });   // every game on the board, plus games in progress
    // v7 live practice: games in progress re-priced from the score and clock against the books' live prices (trackLive)
    if (data.live?.length) {
      await T.loadLiveOdds(sp).catch(() => null);
      const today = ymd(new Date());
      let lgs = []; try { lgs = await T.leaguesOn(sp, today); } catch (_) { lgs = []; }
      const bs = await pool(lgs, 4, lg => T.board(sp, lg, today).catch(() => null));
      const rows = bs.flatMap(j => (j ? liveBoard(j, sp) : []));
      try { livePrac[sp] = T.trackLive(data, sp, rows); } catch (e) { livePrac[sp] = `error: ${String(e.message || e).slice(0, 60)}`; }
    }
    if (!data.games.length) { logged[sp] = 0; continue; }
    const ranked = T.rankSlate(data.games, sp);
    logged[sp] = T.trackSlate(ranked, sp, data.slateDate);
    for (const r of ranked.rows) if (r.md && r.mkt?.fair && !r.mkt.booksStale && r.date && Number.isFinite(Date.parse(r.date))) {
      const day = T.etISO(r.date);
      priced.push({ key: T.trackKey(sp, day, r.md.away.abbr, r.md.home.abbr), sport: sp, day, time: r.time || "", kal: r.kal || null, eventId: r.eventId || null, away: r.md.away.abbr, home: r.md.home.abbr, league: r.league || null, date: r.date,
        awayName: r.md.away.name || r.md.away.abbr, homeName: r.md.home.name || r.md.home.abbr });
    }
  } catch (e) { logged[sp] = `error: ${String(e.message || e).slice(0, 80)}`; }
}

// ---- 2. grade what has started (finals from the scoreboard; up to 10 days back) ----
// ET calendar days back from today: counted on the date itself (noon UTC), so a 23- or 25-hour DST day can't skip or repeat one
const etToday = T.etISO(new Date()), etBack = k => new Date(Date.parse(`${etToday}T12:00:00Z`) - k * 864e5).toISOString().slice(0, 10);
const st = T.trackLoad(), cut = etBack(10);
const graded = {};
for (const sp of T.SPORT_KEYS) {
  const pend = Object.values(st.games).filter(g => g.sport === sp && !g.result && g.day >= cut && T.startedET(g));
  if (!pend.length) continue;
  try { graded[sp] = await T.fetchFinals(sp, pend); } catch (e) { graded[sp] = `error: ${String(e.message || e).slice(0, 80)}`; }
}

// ---- 2b. every finished game gets a call: one the tracker never logged before it started is rebuilt from pre-game ----
// data (closing odds, both teams' numbers with this game taken back out), logged as late, graded, and learned from.
const etDays = [2, 1, 0].map(etBack);
const compact = d => d.replace(/-/g, "");
const finals = {};                                          // sport -> finished games on the boards, last three days
for (const sp of T.SPORT_KEYS) {
  if (T.isField(sp) || !ROUTES[sp]) continue;
  const jobs = [];
  for (const d of etDays) { let lgs = []; try { lgs = await T.leaguesOn(sp, compact(d)); } catch (_) { lgs = []; } for (const lg of lgs) jobs.push([lg, d]); }
  const boards = await pool(jobs, 6, ([lg, d]) => T.board(sp, lg, compact(d)).catch(() => null));
  const seen = new Set(), list = (finals[sp] = []);
  jobs.forEach(([lg, d], i) => {
    const j = boards[i];
    if (T.isIndiv(sp)) { for (const r of liveBoard(j, sp)) if (r.state === "post" && !seen.has(r.id)) { seen.add(r.id); list.push({ league: lg, row: { ...r, slug: lg }, day: d }); } return; }
    for (const ev of j?.events || []) {
      const st = ev.competitions?.[0]?.status?.type || ev.status?.type || {};
      if (st.state === "post" && st.completed !== false && !seen.has(String(ev.id))) { seen.add(String(ev.id)); list.push({ league: lg, ev, day: d }); }
    }
  });
}
const REBUILD_MAX = 300, rebuilt = {};
let nRebuilt = 0;
const have = T.trackLoad().games;
for (const sp of Object.keys(finals)) {
  if (T.isIndiv(sp)) continue;
  for (const f of finals[sp]) {
    if (nRebuilt >= REBUILD_MAX) break;
    const c = f.ev.competitions?.[0], A = c?.competitors?.find(x => x.homeAway === "away"), H = c?.competitors?.find(x => x.homeAway === "home");
    if (!A || !H) continue;
    const key = T.trackKey(sp, T.etISO(f.ev.date), A.team?.abbreviation || "", H.team?.abbreviation || "");
    if (have[key]) continue;
    let rec = null;
    try { rec = await T.reconstructCall(sp, f.league, f.ev.id, compact(f.day)); } catch (e) { rec = null; }
    if (!rec) continue;
    const { final, ...keep } = rec;
    if (T.trackUpsert(keep) && T.trackGrade(keep.key, final.as, final.hs)) { nRebuilt++; rebuilt[sp] = (rebuilt[sp] || 0) + 1; have[keep.key] = keep; }
  }
}

// ---- 3. tidy, learn, write ----
const all = T.trackLoad().games;
for (const [k, g] of Object.entries(all)) if ((!g.result && g.day < cut) || BOGUS(g.day)) delete all[k];   // never got a final (postponed / cancelled), or a placeholder date
const learned = T.refreshLearned(), stats = {};
for (const sp of T.SPORT_KEYS) {
  const S = T.trackStats(all, sp);
  if (S.logged) stats[sp] = { logged: S.logged, graded: S.graded, pending: S.pending, picks: S.picks, ml: S.ml, total: S.total };
}
const by = {};
for (const g of Object.values(all)) { const rel = `${g.sport}/${g.day.slice(0, 7)}.json`; (by[rel] = by[rel] || {})[g.key] = g; }
let wrote = 0;
const now = new Date().toISOString();
for (const [rel, gs] of Object.entries(by)) {
  const sorted = Object.fromEntries(Object.entries(gs).sort(([a], [b]) => (a < b ? -1 : 1)));
  const prev = files[rel] ? (() => { try { return JSON.stringify(JSON.parse(files[rel]).games); } catch (_) { return ""; } })() : "";
  if (prev === JSON.stringify(sorted)) continue;           // unchanged: leave the file (and its timestamp) alone
  mkdirSync(join(DIR, rel.split("/")[0]), { recursive: true });
  writeFileSync(join(DIR, rel), JSON.stringify({ updated: now, games: sorted }));
  wrote++;
}
writeFileSync(join(ROOT, "data", "learned.json"), JSON.stringify({ updated: now, sports: learned, stats }));

// ---- 3b. the Kalshi price log: data/kalshi/prices/<SPORT>/<YYYY-MM>.json, a snapshot each run until the game starts ----
const KDIR = join(ROOT, "data", "kalshi", "prices"), kfiles = {}, nowGames = {};
const kload = rel => kfiles[rel] || (kfiles[rel] = (() => { try { return JSON.parse(readFileSync(join(KDIR, rel), "utf8")); } catch (_) { return { games: {} }; } })());
let kLogged = 0;
for (const { key, sport: sp, day, time, kal: snap } of priced) {
  if (!snap || T.startedET({ day, time })) continue;       // the last snapshot before the start is Kalshi's close
  if (logSnap(kload(logFile(sp, day)), key, { sport: sp, day }, snap, now)) { kLogged++; nowGames[key] = { ...snap, at: now }; }
}
for (const [rel, f] of Object.entries(kfiles)) { mkdirSync(join(KDIR, rel.split("/")[0]), { recursive: true }); writeFileSync(join(KDIR, rel), JSON.stringify({ updated: now, games: f.games })); }
mkdirSync(join(ROOT, "data", "kalshi"), { recursive: true });
writeFileSync(join(ROOT, "data", "kalshi", "now.json"), JSON.stringify({ updated: now, games: nowGames }));

// ---- 3c. price alerts: the best book price over the books' fair price, and news the books haven't priced in (src/alerts.js) ----
{
  const readJ = p => { try { return JSON.parse(readFileSync(join(ROOT, p), "utf8")); } catch (_) { return null; } };
  // FRESH: the books' last pull, V7.bookFreshMin like the engine's (it was 20, but tomorrow's games are pulled every 30
  // min, so every evening nothing qualified and the ticker went blank)
  const ODDS = {}, FRESH = bookFreshMs(), nowMs = Date.now(), stale = [], news = [];
  // price alerts (Dec 13: watch the books; Dec 14: books only): the best price at any fresh book, 2%+ over the books'
  // fair price (6+ fresh books, or 4+ with Pinnacle or Circa), in every market; the v7 price gap, wherever it is
  const CONS = {}, consOf = (sp, eid) => {
    const k = `${sp}|${eid}`; if (k in CONS) return CONS[k];
    const f = (ODDS[sp] = ODDS[sp] || readJ(`data/odds/${sp}.json`) || { games: {} }).games?.[eid];
    if (!f || !(nowMs - Date.parse(f.at || 0) <= FRESH)) return (CONS[k] = null);   // the books' prices have to be fresh
    const fb = freshBooks(f.books, FRESH, nowMs), c = Object.keys(fb).length ? consensus(fb, { now: nowMs, maxAge: FRESH, trust: true, hist: f.hist || null }) : null;   // trusted prices only (Dec 16)
    return (CONS[k] = c ? { c, f, titles: Object.fromEntries(Object.entries(fb).map(([bk, b]) => [bk, b.title || bk])) } : null);
  };
  for (const { key, sport: sp, day, time, kal, eventId: eid, away: aAbbr, home: hAbbr, league, date, awayName: aName, homeName: hName } of priced) {
    if (T.startedET({ day, time }) || !eid) continue;
    const g = consOf(sp, eid); if (!g) continue;
    const proven = mk => provenOf(learned?.[sp]?.clv7?.[mk]);
    for (const x of bookGaps(g.c, kal, g.titles)) stale.push({ sport: sp, key, day, time, date, league, eventId: eid, away: aAbbr, home: hAbbr, awayName: aName, homeName: hName,
      team: x.market === "TOT" ? (x.side === "over" ? "Over" : "Under") : x.side === "home" ? hAbbr : x.side === "away" ? aAbbr : "Draw", ...x, oddsAt: g.f.at, proven: proven(x.market) });
  }
  const NEWS = readJ("data/news/injuries.json"), seenBy = {}, NLOG = readJ("data/news/alerts-log.json") || {};
  mkdirSync(join(ROOT, "data", "news"), { recursive: true });
  for (const x of priced) for (const ab of [x.away, x.home]) { const k = `${x.sport}|${ab}`; if (!seenBy[k] || x.day < seenBy[k].day) seenBy[k] = x; }   // each team's next game
  for (const fl of (NEWS?.flips || []).filter(f => f.key && nowMs - Date.parse(f.at) < 6 * 3600e3)) {
    const x = seenBy[`${fl.sport}|${fl.abbr}`];
    if (!x) continue;
    const { key, sport: sp, day, time } = x, side = fl.abbr === x.home ? "home" : "away";
    if (T.startedET({ day, time })) continue;
    // priced in yet? the books' fair price since we saw the change (books only: no book history, no verdict)
    const g = x.eventId ? consOf(sp, x.eventId) : null, gameOdds = (ODDS[sp] || {}).games?.[x.eventId];
    const chk = newsBooks(fl, gameOdds, side, nowMs);
    news.push({ sport: sp, key, day, time, team: fl.abbr, side, player: fl.name, pos: fl.pos, from: fl.from, to: fl.to, rating: fl.rating, reported: fl.reported || fl.at, note: fl.note, ...(chk || {}) });
    // logged once, to be graded: the bet the news favours, at the best book price right now
    const id = `${key}|${fl.pid}|${fl.to}`, bet = newsSide(fl, side), F = g?.c?.fair?.ml, B = g?.c?.best?.[bet === "home" ? "homeML" : "awayML"];
    if (!NLOG[id] && F && B?.price != null) NLOG[id] = { sport: sp, key, day, time, team: fl.abbr, side, bet, player: fl.name, pos: fl.pos || "", from: fl.from, to: fl.to, rating: fl.rating ?? null, at: fl.at, seen: now,
      price: B.price, venue: g.titles[B.book] || B.book, fairAt: +F[bet].toFixed(3), unmoved: chk ? !!chk.unmoved : null, move: chk?.move ?? null, src: chk?.src || (chk ? "kalshi" : null) };
  }
  // every logged news alert: the books' fair for its bet until the start (the close), then graded on the final
  const GAMES = T.trackLoad().games;
  for (const [id, e] of Object.entries(NLOG)) {
    if (e.res) continue;
    if (!T.startedET({ day: e.day, time: e.time })) { const x = priced.find(k => k.key === e.key), g = x?.eventId ? consOf(e.sport, x.eventId) : null, F = g?.c?.fair?.ml; if (F?.[e.bet] != null) { e.closeFair = +F[e.bet].toFixed(3); e.closeAt = now; } continue; }
    const r = GAMES[e.key]?.result; if (!r) { if (nowMs - Date.parse(e.seen) > 10 * 864e5) delete NLOG[id]; continue; }
    const gr = gradeNews(e, r, e.closeFair); if (gr) Object.assign(e, gr, { graded: now });
  }
  for (const [id, e] of Object.entries(NLOG)) if (nowMs - Date.parse(e.seen) > 60 * 864e5) delete NLOG[id];
  writeFileSync(join(ROOT, "data", "news", "alerts-log.json"), JSON.stringify(NLOG));
  stale.sort((a, b) => b.ev - a.ev);
  // v7 picks still to come (for the ticker): the tracker's records with an official pick, and (teal) its practice picks
  const picks = [], practice = [];
  for (const g of Object.values(T.trackLoad().games)) {
    if (g.result || g.v !== 7 || T.startedET(g) || !(g.pick || g.practice)) continue;
    const pl = (g.plays || []).find(p => p.key === (g.pick || g.practice)); if (!pl) continue;
    const ks = priced.find(x => x.key === g.key);
    (g.pick ? picks : practice).push({ sport: g.sport, key: g.key, day: g.day, time: g.time || "", away: g.away?.abbr, home: g.home?.abbr, awayName: g.away?.name, homeName: g.home?.name, market: pl.market, side: pl.side, line: pl.line ?? null, odds: pl.odds, mev: pl.mev ?? null, book: pl.book || (pl.venue === "kalshi" ? "Kalshi" : null), grade: g.grade || null,
      eventId: ks?.eventId || null, league: ks?.league || g.league || null, date: ks?.date || null });
  }
  // the free books feed (Action Network) is unofficial: flag any sport with games still to come whose pull has gone stale
  const AN = readJ("data/odds/an.json"), etCompact = ymd(new Date()), feed = [];
  const upcoming = new Set(priced.filter(x => !T.startedET(x)).map(x => x.sport));
  for (const sp of upcoming) {
    if (!["NFL", "CFB", "NBA", "WNBA", "CBB", "CBBW", "NHL", "MLB", "Soccer"].includes(sp)) continue;
    const last = AN?.last?.[`${sp}|${sp === "NFL" || sp === "CFB" ? "week" : etCompact}`], mins = last ? Math.round((nowMs - Date.parse(last)) / 60e3) : null;
    if (mins == null || mins > (sp === "NFL" || sp === "CFB" ? 75 : 40)) feed.push({ sport: sp, mins, last: last || null });
  }
  const newsGrade = newsStats(NLOG);
  writeFileSync(join(ROOT, "data", "alerts.json"), JSON.stringify({ updated: now, stale, news, feed, picks, practice, newsGrade }));
  if (feed.length) console.log(`books feed stale: ${feed.map(f => `${f.sport} ${f.mins ?? "never"} min`).join(", ")}`);
  console.log(`news graded: ${JSON.stringify(newsGrade)}`);
  console.log(`alerts: ${picks.length} official picks, ${practice.length} practice picks, ${stale.length} price gaps at the books (${stale.filter(x => x.proven).length} in proven markets), ${news.length} key injury flips (${news.filter(n => n.unmoved).length} not priced in yet)`);
}

// ---- 4. the archive: every finished game, every sport and league, call or no call ----
// data/games/<SPORT>/<YYYY-MM-DD>.json: the full box score (summary route), the game rundown, the algo's call and the
// post-game review of it. Committed to the repo (not shipped with the site), so future analysis can read our own logs.
const GDIR = join(ROOT, "data", "games"), SUMMARY_MAX = 300, day0 = {};
let nArchived = 0, nSummaries = 0;
const loadDay = (sp, day) => {
  const k = `${sp}/${day}`;
  if (!day0[k]) { let g = {}; try { g = JSON.parse(readFileSync(join(GDIR, sp, `${day}.json`), "utf8")).games || {}; } catch (_) { g = {}; } day0[k] = { sp, day, games: g, dirty: false }; }
  return day0[k];
};
const recs = T.trackLoad().games;
const recFor = (sp, day, a, h, eid) => recs[T.trackKey(sp, day, a, h)] || Object.values(recs).find(g => g.sport === sp && g.eid != null && String(g.eid) === String(eid)) || null;
const stale = x => x && x.partial && Date.now() - Date.parse(x.archived || 0) > 864e5;   // give up on a summary after a day
// a month file whose records all moved or were dropped would otherwise keep stale copies of them
for (const rel of Object.keys(files)) if (!by[rel] && existsSync(join(DIR, rel))) { unlinkSync(join(DIR, rel)); wrote++; }
const archiveCounts = {};
for (const [sp, list] of Object.entries(finals)) {
  for (const f of list) {
    if (T.isIndiv(sp)) {                                     // tennis / MMA: the board row is the box score
      const day = T.etISO(f.row.date || new Date().toISOString()), D = loadDay(sp, day), id = String(f.row.id);
      if (D.games[id]) continue;
      const F = T.indivFinal(sp, f.row), rec = Object.values(recs).find(g => g.sport === sp && String(g.eid) === id) || null;
      D.games[id] = archiveGame(F, sp, { league: f.league, leagueName: leagueName(sp, f.league), day, date: f.row.date || "", rec, rundown: finalRundown(F, sp, rec, learned).paras, review: algoReview(F, sp, rec, learned) });
      D.dirty = true; nArchived++; archiveCounts[sp] = (archiveCounts[sp] || 0) + 1;
      continue;
    }
    if (BOGUS(T.etISO(f.ev.date))) continue;                // a placeholder date: not archived
    const day = T.etISO(f.ev.date), D = loadDay(sp, day), id = String(f.ev.id), old = D.games[id];
    if (old && (!old.partial || stale(old))) continue;
    if (nSummaries >= SUMMARY_MAX) continue;                 // the rest wait for the next run
    nSummaries++;
    let j = null;
    try { const r = await fetch(summaryUrl(sp, f.league, id)); j = r.ok ? await r.json() : null; } catch (_) { j = null; }
    let F = j ? parseFinal(j, sp) : null, partial = false;
    if (!F || !Number.isFinite(F.away?.score) || !Number.isFinite(F.home?.score)) { if (old) continue; F = boardFinal(f.ev, sp); partial = true; }
    if (!F) continue;
    const rec = recFor(sp, day, F.away.abbr, F.home.abbr, id);
    D.games[id] = archiveGame(F, sp, { league: f.league, leagueName: leagueName(sp, f.league), day, date: f.ev.date, rec, rundown: finalRundown(F, sp, rec, learned).paras, review: algoReview(F, sp, rec, learned), partial });
    D.dirty = true; nArchived++; archiveCounts[sp] = (archiveCounts[sp] || 0) + 1;
  }
}
// golf / racing: each tour's finished event, the whole leaderboard
for (const sp of T.SPORT_KEYS.filter(T.isField)) {
  const R = ROUTES[sp];
  const evs = (await pool(R.leagues, 5, lg => fetch(`${SITE}/${R.sport}/${lg}/scoreboard`).then(r => (r.ok ? r.json() : null)).then(j => fieldBoard(j).map(e => ({ ...e, slug: lg }))).catch(() => []))).flat();
  for (const e of evs) {
    if (e.state !== "post") continue;
    const day = T.etISO(e.end || e.date), D = loadDay(sp, day);
    if (D.games[e.id]) continue;
    D.games[e.id] = { id: e.id, sport: sp, league: e.slug, leagueName: e.league || leagueName(sp, e.slug), day, date: e.date, end: e.end, name: e.name, session: e.session, detail: e.detail, rows: e.rows, archived: new Date().toISOString() };
    D.dirty = true; nArchived++; archiveCounts[sp] = (archiveCounts[sp] || 0) + 1;
  }
}
for (const D of Object.values(day0)) {
  if (!D.dirty) continue;
  mkdirSync(join(GDIR, D.sp), { recursive: true });
  const sorted = Object.fromEntries(Object.entries(D.games).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(join(GDIR, D.sp, `${D.day}.json`), JSON.stringify({ updated: new Date().toISOString(), games: sorted }));
}
// the Practice tab: every practice pick, live edge and graded news alert in one file. Served only through /api/practice
// to the people allowed to see it (scripts/build.mjs bundles it into the function; it never goes to the public data)
let practiceN = null;
try {
  const rj = p => { try { return JSON.parse(readFileSync(join(ROOT, p), "utf8")); } catch (_) { return {}; } };
  const P = compilePractice(T.trackLoad().games, { learned: rj("data/learned.json"), news: rj("data/news/alerts-log.json") });
  writeFileSync(join(ROOT, "data", "practice.json"), JSON.stringify(P)); practiceN = { picks: P.picks.length, live: P.live.length, news: P.news.length };
} catch (e) { console.log(`practice file: ${e.message}`); }
// v7: games still to come, how many are priced off fresh books, and the practice / official picks among them
const v7 = { upcoming: 0, books: 0, practice: 0, official: 0 };
for (const g of Object.values(all)) { if (g.result || g.v !== 7) continue; v7.upcoming++; if (g.mkt?.fair) v7.books++; if (g.practice) v7.practice++; if (g.pick) v7.official++; }
console.log(JSON.stringify({ v7, livePrac, practiceN, records: { before, after: Object.keys(all).length }, kalshi: { markets: kalshiMarkets, logged: kLogged }, logged, graded, rebuilt, archived: archiveCounts, summaries: nSummaries, filesWritten: wrote, requests: calls, failed: fails }));
