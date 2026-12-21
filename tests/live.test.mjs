// Dec 14: live prices from the books (Action Network's is_live outcomes), replacing Kalshi for live practice. The
// fixture is a real college basketball game in progress (Stetson at Cincinnati, first half), pulled from the free feed.
import { build } from "esbuild";
import { mkdtempSync, readFileSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { parseANLiveBoard, parseANBoard, consensus, liveQuote } from "../src/odds.js";
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) pass++; else { fail++; console.log("  FAIL:", n, d === undefined ? "" : JSON.stringify(d).slice(0, 400)); } };
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const F = JSON.parse(readFileSync(join(root, "tests/fixtures/an_live_cbb.json"), "utf8")), at = new Date().toISOString();
const L = parseANLiveBoard(F, at);
check("live: the game in progress is parsed from its live prices", L.length === 1 && L[0].home === "Cincinnati Bearcats" && L[0].away === "Stetson Hatters", L.map(e => [e.home, e.away]));
const bk = L[0].books;
check("live: only is_live prices marked normal (a live 'opener' is the first in-game line, not the current one)", bk.betrivers && bk.bet365 && !bk.fanduel && !bk.parx, Object.keys(bk));
check("live: BetRivers' live spread and total are its in-game numbers (-29.5, 145.5), not its pre-game ones", bk.betrivers.sp?.home?.[0] === -29.5 && bk.betrivers.tot?.line === 145.5, bk.betrivers);
check("live: books are tagged as live", Object.values(bk).every(b => b.src === "an-live"));
check("pre-game parser still skips a game in progress", parseANBoard(F, at).length === 0);
// quotes for a bet at the books' live line
const c = consensus(bk);
const q = liveQuote(c, { market: "TOT", side: "over", line: c.fair?.tot?.line });
check("live quote: a total at the books' live line gets the fair chance and best price", !c.fair?.tot || (q && q.fair > 0 && q.fair < 1 && Number.isFinite(q.price)), { fair: c.fair, q });
check("live quote: a bet off the books' line gets none", liveQuote(c, { market: "TOT", side: "over", line: 200 }) === null);

// ---- live practice on the books (trackLive) ----
const out = join(mkdtempSync(join(tmpdir(), "bblv-")), "engine.mjs"), mem = new Map();
globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: () => null, length: 0 };
await build({ entryPoints: [join(root, "src/boardroom.jsx")], bundle: true, platform: "node", format: "esm", outfile: out, jsx: "automatic", loader: { ".jsx": "jsx" }, define: { "process.env.NODE_ENV": '"production"', __BUILD__: '"test"' }, logLevel: "error" });
const { engine: E, tracker: T } = await import(out);
// the books' live prices: used while under 12 minutes old, not after (fake feed, hand-picked ages)
const feed = (sport, ageMin) => { const at = new Date(Date.now() - ageMin * 60e3).toISOString(), b = (h, a) => ({ title: "b", at, u: at, ml: { home: h, away: a } });
  globalThis.fetch = async () => new Response(JSON.stringify({ at, games: { "500": { at, books: { dk: b(-300, 250), fd: b(-290, 245), mgm: b(-310, 255) } } } }), { status: 200 }); return T.loadLiveOdds(sport); };
await feed("LF1", 11); check("live books 11 minutes old are used", T.liveBooksFor("LF1", 500)?.n === 3, T.liveBooksFor("LF1", 500));
await feed("LF2", 13); check("live books 13 minutes old are not used", T.liveBooksFor("LF2", 500) === null);
check("a game with no live books gets none", T.liveBooksFor("LF1", 999) === null);

// trackLive end to end: home up 30 at the half, books price the home side at -300/-290/-310. The edge is logged from the
// books (best home price -290 at fd, fair about 0.72 by hand: 0.75 / (0.75 + 0.2857)), never from a Kalshi price.
{ mem.clear();
  const now = new Date().toISOString(), day = new Date(now).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const tm = (abbr, name) => ({ abbr, name, gpg: 114, ga: 114, gp: 20, rec: "10-10" });
  const g0 = { id: "500", date: now, state: "in", away: tm("AAA", "Away Hoops"), home: tm("BBB", "Home Hoops"), mkt: { homeML: -110, awayML: -110, awaySpread: 0.5, total: 228 } };
  const key = `NBA|${day}|AAA@BBB`;
  T.trackUpsert({ key, sport: "NBA", day, time: "7:00 PM", source: "slate", at: Date.now(), away: { abbr: "AAA" }, home: { abbr: "BBB" }, p: { h: 0.5, a: 0.5 }, mkt: {}, plays: [], pick: null });
  await feed("NBA", 1);
  const row = { id: "500", state: "in", period: 2, clock: 0, display: "Halftime", detail: "Halftime", away: { abbr: "AAA", score: "40" }, home: { abbr: "BBB", score: "70" } };
  const n = T.trackLive({ live: [g0] }, "NBA", [row]);
  const lp = T.trackLoad().games[key].livePrac || [], h = lp.find(e => e.key === "ml-home");
  check("trackLive logs the live edge from the books: best live price, books source, no Kalshi fields", n >= 1 && h && h.src === "books" && h.odds === -290 && h.fair > 0.70 && h.fair < 0.75 && h.edge >= E.LIVE_EDGE && !("ask" in h) && lp.every(e => e.src === "books"), lp);
  check("a second run does not log the same edge twice", T.trackLive({ live: [g0] }, "NBA", [row]) === 0 || T.trackLoad().games[key].livePrac.filter(e => e.key === "ml-home").length === 1);
  const st = T.trackStats(T.trackLoad().games, "NBA");
  check("live practice counts nothing until the game is graded", st.livePrac.n === 0 && st.livePrac.pending === lp.length, st.livePrac); }
// v7Learn: a Kalshi-era live edge is kept on the record but not counted
const games = {};
for (let i = 0; i < 3; i++) games[`NBA|2026-12-1${i}|A@B${i}`] = { sport: "NBA", day: `2026-12-1${i}`, away: { abbr: "A" }, home: { abbr: `B${i}` }, result: { as: 1, hs: 2 }, plays: [], entries: [],
  livePrac: [{ key: "ml-home", market: "ML", side: "home", odds: -150, ask: 0.6, res: "W", u: 0.67 }, ...(i === 0 ? [{ key: "ml-away", market: "ML", side: "away", odds: 120, src: "books", res: "L", u: -1 }] : [])] };
const lp = E.learnFrom(games, "NBA").livePrac;
check("learned: only the books-based live edge counts (1 graded, 0-1)", lp.n === 1 && lp.l === 1 && lp.w === 0, lp);
console.log(`live: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
