// The sharp layer: sharp-weighted fair prices and best-price shopping (src/odds.js), closing line value on every pick,
// quarter-Kelly staking with caps, the CLV switch on markets (boardroom.jsx tracker), price alerts (src/alerts.js) and
// career stats in player ratings (routes.js withCareer).
import { build } from "esbuild";
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { consensus, devig, BOOKS, SHARP, oddsUrl } from "../src/odds.js";
import { parseInjuries, diffInjuries, severity, staleSides, kalshiCost, newsCheck, midAt } from "../src/alerts.js";
import { withCareer, CAREER_K, athleteCareerUrl } from "../src/routes.js";
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) pass++; else { fail++; console.log("  FAIL:", n, d === undefined ? "" : JSON.stringify(d).slice(0, 400)); } };
const near = (a, b, t = 1e-3) => Math.abs(a - b) <= t;
const root = join(dirname(fileURLToPath(import.meta.url)), ".."), out = join(mkdtempSync(join(tmpdir(), "bbsharp-")), "engine.mjs");
const mem = new Map();
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: () => null, get length() { return mem.size; } };
await build({ entryPoints: [join(root, "src/boardroom.jsx")], bundle: true, platform: "node", format: "esm", outfile: out, jsx: "automatic", loader: { ".jsx": "jsx" }, define: { "process.env.NODE_ENV": '"production"' }, logLevel: "error" });
const { tracker: T } = await import(out);
const dec = o => (o > 0 ? 1 + o / 100 : 1 + 100 / -o);

// ---- 1. sharp-weighted fair price ----
const now = Date.parse("2026-12-07T15:00:00Z"), u = m => new Date(now - m * 60e3).toISOString();
const books = {
  pinnacle: { title: "Pinnacle", u: u(5), ml: { home: -200, away: 180 }, sp: { home: [-4.5, -105], away: [4.5, -105] }, tot: { line: 47.5, over: -104, under: -106 } },
  draftkings: { title: "DraftKings", u: u(5), ml: { home: -240, away: 200 }, sp: { home: [-5.5, -110], away: [5.5, -110] }, tot: { line: 47.5, over: -110, under: -110 } },
  fanduel: { title: "FanDuel", u: u(90), ml: { home: -230, away: 215 }, sp: { home: [-4.5, -112], away: [4.5, -108] }, tot: { line: 48, over: -110, under: -110 } },
  betmgm: { title: "BetMGM", u: u(10), ml: { home: -250, away: 205 }, sp: { home: [-4.5, -115], away: [4.5, -105] }, tot: { line: 47.5, over: -115, under: -105 } },
};
const c = consensus(books, { now, maxAge: 45 * 60e3 });
const pin = devig([-200, 180])[0], soft = ["draftkings", "fanduel", "betmgm"].map(k => devig([books[k].ml.home, books[k].ml.away])[0]);
check("fair moneyline: Pinnacle counts 5x a retail book", near(c.fair.ml.home, (5 * pin + soft.reduce((a, b) => a + b, 0)) / 8), [c.fair.ml.home, pin, soft]);
check("fair moneyline: margin-free (home + away = 1)", near(c.fair.ml.home + c.fair.ml.away, 1, 1e-9));
check("fair spread line is the sharp book's (+4.5), not the median", c.fair.sp.line === 4.5 && c.fair.sp.src === "pinnacle", c.fair.sp);
check("fair spread chance from the books quoting that line", near(c.fair.sp.home, (5 * devig([-105, -105])[0] + devig([-112, -108])[0] + devig([-115, -105])[0]) / 7), c.fair.sp);
check("fair total: sharp line, sharp-weighted", c.fair.tot.line === 47.5 && c.fair.tot.src === "pinnacle");
check("best price only from fresh books (FanDuel 90 min old is skipped)", c.best.awayML.book === "BetMGM" && c.best.awayML.price === 205, c.best.awayML);
check("best spread price at the fair line", c.best.line === 4.5 && c.best.awaySpread.price === -105 && c.best.homeSpread.price === -105, c.best);
check("sharp books named", JSON.stringify(c.sharp) === '["pinnacle"]');
check("no sharp book: weighted median line, every book counting 1", consensus({ dk: books.draftkings, mgm: books.betmgm }, { now }).fair.sp.line === 4.5 || consensus({ dk: books.draftkings, mgm: books.betmgm }, { now }).fair.sp.line === 5.5);
check("v7: The Odds API pulls Pinnacle's moneyline alone (1 credit); the ten-book list stays for a paid plan", BOOKS.length === 10 && /bookmakers=pinnacle&markets=h2h&/.test(oddsUrl("basketball_nba")) && SHARP.pinnacle > SHARP.circasports);

// the engine reads it: fresh -> fair + best price; stale -> ESPN's line kept, books shown only
T.BOOKS_SET("NFL", { "9": { at: new Date().toISOString(), books: Object.fromEntries(Object.entries(books).map(([k, b]) => [k, { ...b, u: new Date().toISOString() }])), open: { awaySpread: 5.5 } } });
const g = { id: "9", state: "pre", mkt: { awaySpread: 5.5, total: 47, homeML: -240, awayML: 200, awaySpreadOpen: 6 } };
const m = T.booksMarket("NFL", g);
check("engine market: the fair (sharp) line and the best price at it", m.awaySpread === 4.5 && m.awayML === 215 && m.fair.ml.src === "pinnacle" && m.src.awayML === "FanDuel", m);
T.BOOKS_SET("NFL", { "9": { at: new Date(Date.now() - 3 * 3600e3).toISOString(), books } });
const ms = T.booksMarket("NFL", g);
check("stale books (3 h old): ESPN's line kept, not used for the fair price", ms.booksStale === true && ms.awaySpread === 5.5 && !ms.fair, ms);
check("live and finished games keep their own path (no pre-game books market)", T.booksMarket("NFL", { ...g, state: "in" }) === null && T.booksMarket("NFL", { ...g, state: "post" }) === null);

// ---- 2. closing line value ----
const close = { sport: "NFL", mkt: { homeML: -220, awayML: 190, awaySpread: 3.5, total: 47, so: [-110, -110], to: [-110, -110], fair: { ml: [0.66, 0.34, 0], sp: [3.5, 0.5], tot: [47, 0.5], src: "pinnacle" } }, kal: { ml: { home: [0.64, 0.66], away: [0.33, 0.35] } } };
const e1 = { key: "ml-away", market: "ML", side: "away", odds: 220 };
const k1 = T.clvOf(e1, close, "NFL");
check("CLV moneyline: closing fair chance x entry price - 1", near(k1.clv, 0.34 * 3.2 - 1, 1e-4) && k1.src === "pinnacle", k1);
check("CLV vs Kalshi's closing mid", near(k1.clvK, 0.34 * 3.2 - 1, 1e-4));
const e2 = { key: "sp-away", market: "SPR", side: "away", line: 4.5, odds: -110 }, k2 = T.clvOf(e2, close, "NFL");
check("CLV spread: got +4.5, closed +3.5 at even money -> positive", k2.clv > 0 && T.closeChance(e2, close, "NFL") > 0.52, k2);
const e3 = { key: "sp-home", market: "SPR", side: "home", line: -2.5, odds: -110 }, p3 = T.closeChance(e3, close, "NFL");
check("CLV spread: home -2.5 when it closed -3.5 -> better than 50%", p3 > 0.5, p3);
const e4 = { key: "tot-over", market: "TOT", side: "over", line: 48.5, odds: -110 };
check("CLV total: over 48.5 when it closed 47 -> negative", T.clvOf(e4, close, "NFL").clv < 0);
check("CLV without a fair snapshot: the closing prices with the margin taken out", T.closeChance(e1, { mkt: { homeML: -220, awayML: 190 } }, "NFL") > 0.3);

// entries lock the first price; the record keeps updating to the close
mem.clear();
const rec = (odds, pick = "ml-away") => ({ key: "NFL|2099-01-01|AAA@BBB", sport: "NFL", day: "2099-01-01", time: "1:00 PM", source: "slate", at: Date.now(), away: { abbr: "AAA" }, home: { abbr: "BBB" }, plays: [{ key: "ml-away", market: "ML", side: "away", odds, ev: 0.05, edge: 3, stake: 0.8 }, { key: "ml-home", market: "ML", side: "home", odds: -250 }], pick, p: { h: 0.6, a: 0.4 }, mkt: { homeML: -250, awayML: odds } });
T.trackUpsert(rec(240)); T.trackUpsert(rec(200)); T.trackUpsert(rec(190, null));
const st = JSON.parse(mem.get(T.TRACK_LS)).games["NFL|2099-01-01|AAA@BBB"];
check("entry: the price when it first became a pick is kept (+240), the record moves to the close (+190)", st.entries.length === 1 && st.entries[0].odds === 240 && st.mkt.awayML === 190 && st.first.mkt.awayML === 240, st);
T.trackGrade("NFL|2099-01-01|AAA@BBB", 24, 20);
const gr = JSON.parse(mem.get(T.TRACK_LS)).games["NFL|2099-01-01|AAA@BBB"].entries[0];
check("graded entry: won at its own price, with its CLV", gr.res === "W" && near(gr.u, 2.4) && Number.isFinite(gr.clv), gr);

// stats + the CLV switch
const mk = (n, clv, market = "SPR") => Array.from({ length: n }, (_, i) => ({ sport: "NBA", day: `2026-11-${String(1 + (i % 28)).padStart(2, "0")}`, result: { as: 1, hs: 0 }, entries: [{ market, clv: clv + (i % 2 ? 0.01 : -0.01), res: i % 2 ? "W" : "L", u: i % 2 ? 0.9 : -1, stake: 1 }] }));
const cs = T.clvStats(mk(60, -0.03));
check("CLV stats: mean, standard error, share beating the close", near(cs.SPR.mean, -0.03, 1e-9) && cs.SPR.n === 60 && cs.SPR.se > 0 && cs.SPR.beat === 0, cs.SPR);
check("a market clearly losing to the close is switched off", cs.SPR.n >= T.CLV_MIN && cs.SPR.mean + 1.645 * cs.SPR.se < 0);
T.setLearned("NBA", { clvOff: ["SPR"], clv: { SPR: { n: 60, mean: -0.03 } } });
check("pick bar: off markets get no official picks", /closing line/.test(T.pickBar({ market: "SPR", ev: 0.05, fair: 0.5 }, "NBA") || ""), T.pickBar({ market: "SPR", ev: 0.05, fair: 0.5 }, "NBA"));
check("pick bar: other markets unaffected", T.pickBar({ market: "ML", ev: 0.05, fair: 0.5 }, "NBA") === null);
check("v4 sports (CBBW, NHL) untouched by the switch", T.pickBar({ market: "SPR", ev: 0.05, fair: 0.5 }, "NHL") === null);

// three-way moneylines: a draw loses a bet on either team (it used to be graded a push)
mem.clear();
const sk = "Soccer|2099-01-02|AAA@BBB", srec = { key: sk, sport: "Soccer", day: "2099-01-02", time: "1:00 PM", source: "slate", at: Date.now(), away: { abbr: "AAA" }, home: { abbr: "BBB" }, p: { h: 0.5, a: 0.3, d: 0.2 }, mkt: {},
  plays: [{ key: "ml-home", market: "ML", side: "home", odds: 120 }, { key: "ml-draw", market: "ML", side: "draw", odds: 240 }, { key: "ml-away", market: "ML", side: "away", odds: 200 }], pick: "ml-home" };
T.trackUpsert(srec); T.trackGrade(sk, 1, 1);
const sg = JSON.parse(mem.get(T.TRACK_LS)).games[sk].plays;
check("soccer draw: home and away moneylines lose, the draw wins", sg[0].res === "L" && sg[0].u === -1 && sg[2].res === "L" && sg[1].res === "W", sg);
Object.assign(T.trackLoad().games[sk].plays[0], { res: "P", u: 0 });        // an old record graded the draw as a push
check("old push re-graded to a loss", T.regradeDraws() === 1 && JSON.parse(mem.get(T.TRACK_LS)).games[sk].plays[0].res === "L");

// ---- 3. quarter Kelly with caps ----
const b1 = T.makeBet({ key: "x", market: "ML", side: "home", odds: 100, w: 0.55, l: 0.45, fair: 0.5, bw: 1, label: "x" });
check("stake: a quarter of Kelly in units of 1% (55% at even money -> Kelly 10% -> 2.5u, capped at 2u)", b1.stake === 2 && near(b1.kelly, 0.1, 1e-9), b1);
const b2 = T.makeBet({ key: "x", market: "ML", side: "home", odds: 100, w: 0.52, l: 0.48, fair: 0.5, bw: 1, label: "x" });
check("stake: a thin edge stakes little (52% at even money -> 1u)", near(b2.stake, 1, 0.01), b2.stake);
const ku = T.kellyUnits(Array.from({ length: 1 }, () => ({ day: "d", entries: [{ res: "W", u: 1, stake: 2 }, { res: "L", u: -1, stake: 2 }] })));
check("per-game cap: 4u asked on one game is scaled to 3u", near(ku.staked, 3) && near(ku.units, 0), ku);
const kd = T.kellyUnits(Array.from({ length: 8 }, (_, i) => ({ day: "d", entries: [{ res: "W", u: 1, stake: 2 }] })));
check("per-day cap: 16u asked in a day is scaled to 10u", near(kd.staked, 10) && near(kd.units, 10), kd);

// ---- 4. alerts ----
check("severity scale", severity("Out") === 3 && severity("Doubtful") === 2 && severity("Questionable") === 1 && severity("") === 0 && severity("Injured Reserve") === 3);
const inj = { injuries: [{ id: "2", displayName: "Boston Celtics", injuries: [{ id: "i1", status: "Out", date: "2026-12-01T00:00Z", shortComment: "Tatum (Achilles) out", athlete: { displayName: "Jayson Tatum", position: { abbreviation: "SF" }, team: { abbreviation: "BOS" }, links: [{ href: "https://www.espn.com/nba/player/_/id/4065648/jayson-tatum" }] } }] }] };
const rows = parseInjuries(inj);
check("injury report parsed: player id, team, status", rows[0].pid === "4065648" && rows[0].abbr === "BOS" && rows[0].status === "Out" && rows[0].pos === "SF", rows[0]);
const d0 = diffInjuries(null, rows, "t0");
check("first report is the baseline (no flips)", d0.flips.length === 0 && d0.snap["4065648"][0] === "Out");
const d1 = diffInjuries({ "4065648": ["Questionable", "BOS", "Jayson Tatum", "SF", "2", "Boston Celtics"] }, rows, "t1");
check("questionable -> out is a flip", d1.flips.length === 1 && d1.flips[0].from === "Questionable" && d1.flips[0].to === "Out");
check("out -> doubtful is not", diffInjuries({ "4065648": ["Doubtful"] }, rows, "t").flips.length === 0);
{ const full = Array.from({ length: 25 }, (_, i) => ({ pid: String(100 + i), status: "Questionable", abbr: "BOS", name: "P" + i, pos: "WR", teamId: "2", team: "Boston" }));
  const prev = { "99": ["Out", "BOS", "Starter", "QB", "2", "Boston"] }, d = diffInjuries(prev, full, "t");
  check("a full list (25): a player falling off the bottom is not 'back', and keeps his status", !d.flips.some(f => f.pid === "99") && d.snap["99"]?.[0] === "Out", d.flips.slice(0, 2));
  check("...and reappearing at the same status isn't a flip", diffInjuries(d.snap, [{ pid: "99", status: "Out", abbr: "BOS", name: "Starter", pos: "QB", teamId: "2", team: "Boston" }, ...full.slice(1)], "t2").flips.length === 0); }
check("off the report (back) is a flip", diffInjuries({ "99": ["Out", "BOS", "X", "C", "2", "Boston"] }, [], "t").flips[0]?.to === "off the report (available)");
check("Kalshi cost includes the fee", near(kalshiCost(0.5), 0.5175));
const ss = staleSides({ ml: { home: [0.6, 0.62], away: [0.37, 0.39] } }, { home: 0.66, away: 0.34 });
check("stale price: Kalshi home 62¢ (+fee 63.6%) vs fair 66% -> alert; away isn't", ss.length === 1 && ss[0].side === "home" && near(ss[0].edge, 0.66 - kalshiCost(0.62)), ss);
const hist = [["2026-12-01T00:00:00Z", 0.6, 0.4, null], ["2026-12-01T00:30:00Z", 0.61, 0.39, null]];
check("Kalshi mid at a moment from the history", midAt(hist, "home", Date.parse("2026-12-01T00:10:00Z")) === 0.6 && midAt(hist, "home", Date.parse("2026-12-01T01:00:00Z")) === 0.61);
const nc = newsCheck({ reported: "2026-12-01T00:10:00Z", at: "2026-12-01T00:12:00Z" }, { hist }, "home", Date.parse("2026-12-01T00:40:00Z"));
check("news check: moved 1¢ since the report -> not priced in", nc.unmoved && nc.move === 0.01 && nc.mins === 30, nc);

// ---- 5. career stats ----
const season = { rating: 80, why: "s", n: 10 }, career = { rating: 70, why: "c", n: 90 };
const wc = withCareer("NFL", season, career);
check("career blend: season counts n/(n+K) (NFL K=8: 10 games -> 56%)", wc.rating === Math.round((10 / 18) * 80 + (8 / 18) * 70) && wc.careerRating === 70, wc);
check("a rookie's career is his season: nothing added", withCareer("NBA", { rating: 75, n: 20, why: "s" }, { rating: 75, n: 20, why: "c" }).rating === 75);
check("no season stats: the career alone", withCareer("MLB", null, career).rating === 70 && withCareer("MLB", null, career).career === true);
check("K by sport: short football seasons count fast, a hitter needs many games", CAREER_K.NFL < CAREER_K.NBA && CAREER_K.MLB >= 60);
check("career routes: league career; soccer every competition", /leagues\/college-football\/athletes\/7\/statistics$/.test(athleteCareerUrl("CFB", "college-football", 7)) && /soccer\/athletes\/7\/statistics$/.test(athleteCareerUrl("Soccer", "eng.1", 7)));

console.log(`sharp: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
