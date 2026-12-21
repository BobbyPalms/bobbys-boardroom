// Dec 13: bad book listings (one book's price far off every other's) are left out before the books are put together,
// a 10%+ gap is never a pick or an alert and stays out of the closing-line proof, the ticker stays on screen, and the
// Practice tab's data is served only to the logins allowed to see it.
import { build } from "esbuild";
import { mkdtempSync, readFileSync } from "fs";
import { spawnSync } from "child_process";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";
import { saneBooks, consensus, freshBooks } from "../src/odds.js";
import { bookFreshMs } from "../src/v7.js";
import { bookGaps } from "../src/alerts.js";
import { compilePractice, betName, practiceRow, practiceLeg, practiceNow } from "../src/practice.js";
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) pass++; else { fail++; console.log("  FAIL:", n, d === undefined ? "" : JSON.stringify(d).slice(0, 400)); } };
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// ---- bad listings ----
const at = new Date().toISOString(), bk = (ml, sp, tot) => ({ title: "b", at, u: at, ...(ml ? { ml } : {}), ...(sp ? { sp } : {}), ...(tot ? { tot } : {}) });
// the real NHL case: nine books +110/-130, BetMGM with the sides backward
const nhl = { dk: bk({ home: -130, away: 110 }), fd: bk({ home: -132, away: 114 }), cz: bk({ home: -138, away: 118 }), b365: bk({ home: -129, away: 109 }), br: bk({ home: -132, away: 114 }), parx: bk({ home: -132, away: 114 }), betmgm: bk({ home: 115, away: -135 }) };
const s1 = saneBooks(nhl);
check("a book with the moneyline sides backward is left out", !s1.books.betmgm.ml && s1.dropped.some(d => d.book === "betmgm" && d.market === "ml"), s1.dropped);
check("the other books all stay", Object.entries(s1.books).filter(([k]) => k !== "betmgm").every(([, b]) => b.ml) && s1.dropped.length === 1);
const c1 = consensus(nhl);
check("the best home price is no longer the backward +115", c1.best.homeML.key !== "betmgm" && c1.best.homeML.price < 0, c1.best.homeML);
check("the fair price counts 6 books, not 7, and says what it left out", c1.fair.ml.n === 6 && c1.dropped?.length === 1);
check("a gap that came from the backward price is gone", bookGaps(c1).filter(g => g.market === "ML").length === 0, bookGaps(c1));
// NBA: a "spread" of 11.5 and "total" of 13.5 from another market
const nba = { dk: bk(null, { home: [1.5, -114], away: [-1.5, -106] }, { line: 215.5, over: -115, under: -105 }), fd: bk(null, { home: [1.5, -110], away: [-1.5, -110] }, { line: 215.5, over: -110, under: -110 }),
  cz: bk(null, { home: [2, -110], away: [-2, -110] }, { line: 216, over: -110, under: -110 }), betmgm: bk(null, { home: [11.5, -550], away: [-11.5, 375] }, { line: 13.5, over: -105, under: -125 }) };
const s2 = saneBooks(nba);
check("a spread and total from another market are left out", !s2.books.betmgm.sp && !s2.books.betmgm.tot && s2.dropped.length === 2, s2.dropped);
// a pick'em: -1.5 at +104 beside +1.5 at -125 is the same game, not a bad listing
const pk = { dk: bk(null, { home: [1.5, -130], away: [-1.5, 107] }), br: bk(null, { home: [-1.5, 102], away: [1.5, -127] }), px: bk(null, { home: [-1.5, 104], away: [1.5, -125] }),
  mgm: bk(null, { home: [1.5, -118], away: [-1.5, -102] }), cz: bk(null, { home: [0, -110], away: [0, -110] }), fan: bk(null, { home: [-1, -110], away: [1, -110] }) };
check("pick'em spreads on both sides of zero all stay", saneBooks(pk).dropped.length === 0, saneBooks(pk).dropped);
// a real disagreement of a few points stays; with only 2 books there is nothing to compare against
const near = { a: bk({ home: -150, away: 130 }), b: bk({ home: -160, away: 140 }), c: bk({ home: -175, away: 150 }), d: bk({ home: -140, away: 120 }) };
check("books a few points apart all stay", saneBooks(near).dropped.length === 0);
check("2 books: nothing to compare, nothing dropped", saneBooks({ a: bk({ home: -130, away: 110 }), b: bk({ home: 115, away: -135 }) }).dropped.length === 0);
// a soccer 3-way book with a draw far off is left out
const soc = { a: bk({ home: 150, away: 180, draw: 230 }), b: bk({ home: 155, away: 175, draw: 225 }), c: bk({ home: 148, away: 185, draw: 235 }), x: bk({ home: 150, away: 180, draw: 900 }) };
check("3-way: a draw price far off the others is left out", saneBooks(soc).dropped.some(d => d.book === "x"), saneBooks(soc).dropped);
// alerts: a 10%+ gap is never an alert
const fair = { fair: { ml: { home: 0.55, away: 0.45, n: 8 } }, sharp: [], best: { homeML: { price: 120, book: "x" }, awayML: { price: 140, book: "y" } } };
const g = bookGaps(fair);
check("price alerts: a 21% gap (bad listing) is not an alert, an 8% one is", !g.some(x => x.side === "home") && g.some(x => x.side === "away" && x.ev > 0.07), g);

// ---- the engine: the 10% bar and the proof ----
const out = join(mkdtempSync(join(tmpdir(), "bbpr-")), "engine.mjs"), mem = new Map();
globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: () => null, length: 0 };
await build({ entryPoints: [join(root, "src/boardroom.jsx")], bundle: true, platform: "node", format: "esm", outfile: out, jsx: "automatic", loader: { ".jsx": "jsx" }, define: { "process.env.NODE_ENV": '"production"', __BUILD__: '"test"' }, logLevel: "error" });
const { engine: E } = await import(out);
// the 10% bar by behaviour at the default settings: 10.5% is a bad listing, 9.5% is a real gap (a practice pick)
const big = E.pickBarV7({ market: "ML", fair: 0.6, mev: 0.105, fairN: 8, modelP: 0.6 }, "NHL"), under = E.pickBarV7({ market: "ML", fair: 0.6, mev: 0.095, fairN: 8, modelP: 0.6 }, "NHL");
check("a 10.5% gap is a bad listing, a 9.5% gap is not", big?.practice === false && /too big to be real/.test(big.why) && under?.practice === true && E.v7Suspect({ v: 7, mev: 0.105 }) && !E.v7Suspect({ v: 7, mev: 0.095 }), { big, under });
const bar = E.pickBarV7({ market: "ML", fair: 0.6, mev: 0.25, fairN: 8, modelP: 0.6 }, "NHL");
check("a 25% gap is a pass, never a practice pick, and says why", bar && bar.practice === false && /too big to be real/.test(bar.why), bar);
const ok = E.pickBarV7({ market: "ML", fair: 0.6, mev: 0.04, fairN: 8, modelP: 0.6 }, "NHL");
check("a 4% gap still makes a practice pick", ok && ok.practice === true, ok);
check("entries logged at a 10%+ gap are suspect; 8.5% isn't", E.v7Suspect({ v: 7, ev: 1.118 }) && !E.v7Suspect({ v: 7, ev: 0.085 }) && !E.v7Suspect({ v: 6, ev: 0.5 }));
const lg = {};
for (let i = 0; i < 70; i++) lg[`NHL|2026-12-0${(i % 9) + 1}|A${i}@B${i}`] = { sport: "NHL", away: { abbr: `A${i}`, name: `A${i}` }, home: { abbr: `B${i}`, name: `B${i}` }, day: `2026-12-0${(i % 9) + 1}`, result: { as: 2, hs: 3 }, p: { h: 0.5, a: 0.5 },
  proj: { total: 6, margin: 0.2, rawTotal: 6, rawMargin: 0.2 }, mkt: { homeML: -110, awayML: -110, total: 6, awaySpread: 1.5 }, plays: [],
  entries: i === 0 ? [{ v: 7, practice: true, key: "ml-home", market: "ML", side: "home", odds: 220, ev: 1.118, clv: 1.2592, pc: 0.706, res: "L", u: -1 }, { v: 7, practice: true, key: "ml-away", market: "ML", side: "away", odds: 120, ev: 0.04, clv: 0.02, pc: 0.47, res: "W", u: 1.2 }] : [] };
const L = E.learnFrom(lg, "NHL");
check("the proof counts the real entry only (bad listing left out)", L?.clv7?.ML?.n === 1 && Math.abs(L.clv7.ML.mean - 0.02) < 1e-6, L?.clv7);

// ---- the Practice tab's data ----
const games = {
  "NHL|2026-12-12|VAN@LA": { key: "NHL|2026-12-12|VAN@LA", sport: "NHL", day: "2026-12-12", time: "10:30 PM ET", away: { abbr: "VAN" }, home: { abbr: "LA" }, result: { as: 3, hs: 2 },
    plays: [{ key: "ml-home", mp: 0.7 }], entries: [{ v: 7, practice: true, key: "ml-home", market: "ML", side: "home", line: null, odds: 220, ev: 1.118, book: "BetMGM", at: Date.now() - 864e5, clv: 1.26, pc: 0.706, res: "L", u: -1 }],
    livePrac: [{ at: Date.now() - 864e5, key: "tot-under", market: "TOT", side: "under", line: 5.5, wc: 0.7, ask: 0.55, odds: -131, edge: 15, clock: "10:00", period: 2, score: [1, 1], res: "W", u: 0.76 }] },
  "CBB|2026-12-12|GONZ@CREI": { key: "CBB|2026-12-12|GONZ@CREI", sport: "CBB", day: "2026-12-12", time: "10:00 PM ET", away: { abbr: "GONZ" }, home: { abbr: "CREI" }, result: { as: 69, hs: 73 },
    plays: [{ key: "ml-home", mp: 0.508 }], entries: [{ v: 7, practice: true, key: "ml-home", market: "ML", side: "home", odds: 100, ev: 0.009, book: "Parx", at: Date.now() - 864e5, clv: 0.028, pc: 0.514, res: "W", u: 1 }, { v: 6, key: "x", market: "ML", side: "away", odds: 100, at: Date.now() }] },
  "CFB|2026-12-21|APP@MTSU": { key: "CFB|2026-12-21|APP@MTSU", sport: "CFB", day: "2026-12-21", away: { abbr: "APP" }, home: { abbr: "MTSU" }, entries: [{ v: 7, practice: true, key: "sp-away", market: "SPR", side: "away", line: -3.5, odds: -110, ev: 0.03, book: "FanDuel", at: Date.now() }] },
};
const P = compilePractice(games, { news: { a: { sport: "NBA", key: "k", day: "2026-12-14", team: "TOR", player: "P", from: "Out", to: "available", bet: "away", price: -118, venue: "Caesars", fairAt: 0.52, seen: new Date().toISOString() } } });
check("practice: every v7 practice entry, newest first, nothing else", P.picks.length === 2 && P.picks[0].sport === "CFB" && !P.picks.some(x => x.bet === "x"), P.picks.map(x => x.bet));
check("practice: bet names read like the board", betName({ away: { abbr: "APP" } }, { market: "SPR", side: "away", line: -3.5 }) === "APP -3.5" && P.picks.some(x => x.bet === "CREI ML") && P.picks.some(x => x.bet === "APP -3.5"));
const nhlS = P.sports.find(s => s.sport === "NHL"), cbbS = P.sports.find(s => s.sport === "CBB");
check("practice: a bad listing is left out everywhere (not listed, not in the record or proof)", !P.picks.some(x => x.sport === "NHL") && nhlS.rec.n === 0 && nhlS.rec.pending === 0 && nhlS.proof.ML.n === 0 && !("suspect" in nhlS.rec), nhlS);
check("practice: the real one counts (W, CLV +2.8%, 49 to go)", cbbS.rec.w === 1 && cbbS.proof.ML.n === 1 && cbbS.proof.ML.clv === 0.028 && cbbS.proof.ML.need === 49, cbbS);
check("practice: pending picks are pending", P.picks.find(x => x.sport === "CFB").status === "pending" && P.total.pending === 1);
check("practice: live edges and news come along; a Kalshi-era live edge is listed but not counted (Dec 14)", P.live.length === 1 && P.live[0].bet === "Under 5.5" && P.live[0].old === true && nhlS.live.n === 0 && nhlS.live.w === 0 && P.news.length === 1);

// ---- only the allowed logins see it ----
const fout = join(mkdtempSync(join(tmpdir(), "bbpa-")), "api.mjs");
await build({ entryPoints: [join(root, "functions/api/[[path]].js")], bundle: true, platform: "neutral", format: "esm", outfile: fout, logLevel: "error" });
const { onRequest, canPractice } = await import(fout);
const db = new DatabaseSync(":memory:");
const stmt = (sql, args = []) => ({ bind: (...a) => stmt(sql, a), first: async () => { const r = db.prepare(sql).get(...args); return r ? { ...r } : null; },
  all: async () => ({ results: db.prepare(sql).all(...args).map(r => ({ ...r })) }), run: async () => { db.prepare(sql).run(...args); return { success: true }; }, _run() { db.prepare(sql).run(...args); } });
const env = { DEV_LOGIN: "1", DB: { prepare: sql => stmt(sql), batch: async list => { for (const s of list) s._run(); return []; } } };
const call = (path, email) => onRequest({ request: new Request(`https://x/api/${path}`, { headers: { "x-dev-email": email } }), env, params: { path: path.split("/") } });
env.PRACTICE_VIEWERS = "viewer@example.test";
const V = "viewer@example.test";
check("allowed: a PRACTICE_VIEWERS login (any capitals)", await canPractice(V, env) && await canPractice(" Viewer@Example.TEST ", env));
check("not allowed: anyone else, or nobody", !(await canPractice("someone@example.test", env)) && !(await canPractice("", env)) && !(await canPractice(null, env)));
{ const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("hashed@example.test")))].map(b => b.toString(16).padStart(2, "0")).join("");
  check("PRACTICE_HASHES (a Pages secret of SHA-256 hashes) lets that login in, and no one else", await canPractice("Hashed@Example.test", { PRACTICE_HASHES: `aa, ${h}` }) && !(await canPractice("other@example.test", { PRACTICE_HASHES: h }))); }
check("PRACTICE_VIEWERS adds several logins without a code change", await canPractice("friend@x.test", { PRACTICE_VIEWERS: "a@b.test, Friend@x.test" }));
const built = [...readFileSync(join(root, "functions/api/[[path]].js"), "utf8").matchAll(/PRACTICE_HASHES = new Set\(\[([^\]]*)\]/g)][0]?.[1].split(",").map(x => x.trim().replace(/"/g, "")).filter(Boolean) || [];
check("the built-in allow-list holds only SHA-256 hashes, never an address", built.length >= 1 && built.every(h => /^[0-9a-f]{64}$/.test(h)), built);
const tracked = spawnSync("git", ["ls-files", "src", "functions", "tests", "scripts"], { cwd: root, encoding: "utf8" }).stdout.split("\n").filter(Boolean);
const leaks = tracked.filter(f => /@(gmail|googlemail|outlook|hotmail|yahoo|icloud|me)\.(com|net|org)\b/i.test(readFileSync(join(root, f), "utf8")));
check("no tracked source or test file carries a personal email address", tracked.length > 20 && !leaks.length, leaks);
const meHim = await (await call("me", V)).json(), meOther = await (await call("me", "other@example.test")).json();
check("/api/me tells his page to draw the tab, and nobody else's", meHim.practice === true && !("practice" in meOther), [meHim, meOther]);
const rHim = await call("practice", V), rOther = await call("practice", "other@example.test"), rOut = await onRequest({ request: new Request("https://x/api/practice"), env, params: { path: ["practice"] } });
check("/api/practice: an allowed login gets the data; anyone else, logged out included, a 404", rHim.status === 200 && "picks" in (await rHim.json()) && rOther.status === 404 && rOut.status === 404, [rHim.status, rOther.status, rOut.status]);
check("the practice file never goes to the public data folder", /data\\\/practice\\\.json/.test(readFileSync(join(root, "scripts/build.mjs"), "utf8")));

// ---- alerts use books pulled in the last 45 min (tomorrow's games are pulled every 30) ----
{ const now = Date.parse("2026-12-20T20:00:00Z"), ago = m => new Date(now - m * 60e3).toISOString(), b = m => ({ title: "b", at: ago(m), u: ago(m), ml: { home: -110, away: -110 } });
  const f = freshBooks({ a: b(44), c: b(46) }, bookFreshMs(), now);
  check("books pulled 44 minutes ago are fresh at the default settings, 46 minutes ago are not", !!f.a && !f.c, Object.keys(f)); }
// ---- live practice: the practice picks followed through their games, and tail-able before they start ----
{
  const team = (abbr, name, score = "") => ({ abbr, name, full: name, score });
  const rowsL = [
    { sport: "NHL", id: "401", league: "nhl", date: "2026-12-14T01:00Z", state: "in", detail: "2nd 8:12", away: team("TB", "Lightning", "2"), home: team("STL", "Blues", "1") },
    { sport: "CBB", id: "402", league: "mens-college-basketball", date: "2026-12-15T03:00Z", state: "pre", detail: "", away: team("ASU", "Arizona State"), home: team("ORST", "Oregon State") },
    { sport: "NHL", id: "403", league: "nhl", date: "2026-12-16T01:00Z", state: "pre", detail: "", away: team("TB", "Lightning"), home: team("STL", "Blues") },
  ];
  const pk = (o) => ({ sport: "NHL", day: "2026-12-13", away: "TB", home: "STL", awayName: "Tampa Bay Lightning", homeName: "St. Louis Blues", market: "ML", side: "away", line: null, odds: 105, ...o });
  const r1 = practiceRow(pk({}), rowsL);
  check("a practice pick finds its game on the board by teams and ET day (not the rematch two days later)", r1?.id === "401", r1);
  const n1 = practiceNow(pk({}), r1);
  check("a live pick shows how it stands right now", n1.state === "in" && n1.now === "W" && n1.score[0] === "2", n1);
  check("...and losing when it is", practiceNow(pk({ side: "home" }), r1).now === "L");
  check("a total grades on the live score", practiceNow(pk({ market: "TOT", side: "under", line: 6.5 }), r1).now === "W");
  const p2 = { sport: "CBB", day: "2026-12-14", away: "ASU", home: "ORST", market: "SPR", side: "away", line: 3.5, odds: -110 };
  const l2 = practiceLeg(p2, practiceRow(p2, rowsL));
  check("an upcoming pick becomes a slip leg on that game (same market, side, line)", l2 && l2.eventId === "402" && l2.market === "spread" && l2.side === "away" && l2.line === 3.5 && l2.state === "pre", l2);
  check("a draw pick is a draw leg", practiceLeg({ ...pk({ side: "draw" }) }, r1)?.market === "draw");
  check("a pick whose game isn't on the board says so", practiceNow(pk({ day: "2026-12-20" }), practiceRow(pk({ day: "2026-12-20" }), rowsL)).state === "off");
}
console.log(`practice: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
