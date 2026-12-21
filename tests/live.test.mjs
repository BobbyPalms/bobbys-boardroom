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
const src = readFileSync(join(root, "src/boardroom.jsx"), "utf8") + readFileSync(join(root, "src/tracker.js"), "utf8").replace(/^export /gm, "");   // the engine moved to src/tracker.js
check("trackLive measures against the books' live fair price, never Kalshi's ask", /const lv = liveBooksFor\(sport, row\.id\)/.test(src) && !/kalshiAsk\(kal, b\)/.test(src) && /src: "books"/.test(src));
check("live practice tallies count the books-based edges only", /\.filter\(e => e\.src === "books"\)\.map\(e => \(\{ e, done: !!g\.result \}\)\)/.test(src));
check("the board's edge line is books only", /const edgeLine = col =>/.test(src) && /vs books/.test(src));
check("live books older than 12 minutes are not used", /LIVE_FRESH = 12 \* 60e3/.test(src));
// v7Learn: a Kalshi-era live edge is kept on the record but not counted
const games = {};
for (let i = 0; i < 3; i++) games[`NBA|2026-12-1${i}|A@B${i}`] = { sport: "NBA", day: `2026-12-1${i}`, away: { abbr: "A" }, home: { abbr: `B${i}` }, result: { as: 1, hs: 2 }, plays: [], entries: [],
  livePrac: [{ key: "ml-home", market: "ML", side: "home", odds: -150, ask: 0.6, res: "W", u: 0.67 }, ...(i === 0 ? [{ key: "ml-away", market: "ML", side: "away", odds: 120, src: "books", res: "L", u: -1 }] : [])] };
const lp = E.learnFrom(games, "NBA").livePrac;
check("learned: only the books-based live edge counts (1 graded, 0-1)", lp.n === 1 && lp.l === 1 && lp.w === 0, lp);
console.log(`live: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
