// Engine v7: Action Network books (free), price-gap picks, the longshot floor in every sport, recalibration, and the
// closing-line proof a market needs before its picks turn official (practice picks until then).
import { build } from "esbuild";
import { mkdtempSync, readFileSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { parseAN, parseANBoard, anBooksUrl, consensus, keepOthers, freshBooks, AN_KEYS, mlGapSoon, gapMarketsSoon, oddsKeyFor, oddsUrl } from "../src/odds.js";
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) pass++; else { fail++; console.log("  FAIL:", n, d === undefined ? "" : JSON.stringify(d).slice(0, 300)); } };
const root = join(dirname(fileURLToPath(import.meta.url)), ".."), out = join(mkdtempSync(join(tmpdir(), "bbv7-")), "engine.mjs");
const mem = new Map();
globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: () => null, length: 0 };
await build({ entryPoints: [join(root, "src/boardroom.jsx")], bundle: true, platform: "node", format: "esm", outfile: out, jsx: "automatic", loader: { ".jsx": "jsx" }, define: { "process.env.NODE_ENV": '"production"', __BUILD__: '"test"' }, logLevel: "error" });
const { engine: E, tracker: T } = await import(out);
const F = JSON.parse(readFileSync(join(root, "tests/fixtures/an_samples.json"), "utf8"));

// ---- Action Network parsing ----
const at = "2026-12-12T20:00:00.000Z";
const e1 = parseAN(F.nba[0], at);
check("AN: a scheduled NBA game parses with its teams", e1 && e1.home === "Miami Heat" && e1.away === "New York Knicks" && e1.t === F.nba[0].start_time, e1 && [e1.home, e1.away]);
check("AN: one entry per book (state copies of DraftKings, FanDuel... count once), no aggregates", Object.keys(e1.books).length >= 6 && Object.keys(e1.books).every(k => AN_KEYS.has(k)), Object.keys(e1.books));
check("AN: every price stamped with when it was pulled", Object.values(e1.books).every(b => b.at === at && b.u === at));
check("AN: moneyline, spread (+/- the same number) and total read", Object.values(e1.books).some(b => b.ml && b.sp && b.tot && b.sp.home[0] === -b.sp.away[0]));
check("AN: the opening line comes from the Open book", e1.open && Number.isFinite(e1.open.total));
const s1 = parseAN(F.soccer[0], at);
check("AN: soccer keeps the draw price", Object.values(s1.books).some(b => b.ml && Number.isFinite(b.ml.draw)));
check("AN: games already started or over are skipped", parseAN({ ...F.nba[0], status: "inprogress" }) === null && parseAN({ ...F.nba[0], status: "complete" }) === null);
check("AN: the board parser keeps games with books only", parseANBoard({ games: [F.nba[0], { ...F.nba[1], markets: {} }] }, at).length === 1);
check("AN: league URLs carry the division filter where needed and the date", /scoreboard\/ncaab\?.*division=D1/.test(anBooksUrl("CBB", "20261212")) && /date=20261212/.test(anBooksUrl("NBA", "20261212")) && /scoreboard\/tennis\?/.test(anBooksUrl("Tennis")) && anBooksUrl("Golf") === null);
const c1 = consensus(e1.books, { now: Date.parse(at) + 60e3, maxAge: 45 * 60e3 });
check("AN books give a fair price from 6+ books and a best price with its book", c1.fair.ml.n >= 6 && c1.best.homeML.book && c1.best.awayML.book, c1.fair.ml);
// merging two sources: the other source's books stay while they're under 6 hours old
const pin = { pinnacle: { title: "Pinnacle", ml: { home: -125, away: 110 }, at: new Date(Date.parse(at) - 3600e3).toISOString() }, old: { title: "x", ml: { home: 100, away: -120 }, at: new Date(Date.parse(at) - 7 * 3600e3).toISOString() } };
const kept = keepOthers(pin, AN_KEYS, Date.parse(at));
check("merge: Pinnacle (another source) kept, a 7-hour-old book dropped", kept.pinnacle && !kept.old, Object.keys(kept));
check("fresh books only: an hour-old Pinnacle is not in a 45-minute fair price", !freshBooks({ ...e1.books, ...kept }, 45 * 60e3, Date.parse(at) + 60e3).pinnacle);

// Pinnacle where it counts: a moneyline gap on a game starting within 75 minutes
{ const now = Date.parse(at) + 60e3, g = { t: new Date(now + 30 * 60e3).toISOString(), books: e1.books };
  const c = consensus(e1.books, { now, maxAge: 45 * 60e3 }), f = c.fair.ml.home, out = { ...e1.books, zz: { title: "Outlier", ml: { home: Math.round(100 * (1.06 / f - 1)), away: c.awayML }, at, u: at } };   // a generous home price, a normal away one
  check("Pinnacle target: no gap = no pull", mlGapSoon(g, { now }) === false);
  check("Pinnacle target: a 5% moneyline gap starting in 30 min = pull", mlGapSoon({ ...g, books: out }, { now }) === true);
  check("Pinnacle target: the same gap 3 hours out = wait", mlGapSoon({ ...g, books: out, t: new Date(now + 3 * 3600e3).toISOString() }, { now }) === false);
  const sp0 = c.fair.sp, spOut = sp0 ? { ...e1.books, zz: { title: "Outlier", sp: { home: [-sp0.line, Math.round(100 * (1.06 / sp0.home - 1))], away: [sp0.line, -160] }, at, u: at } } : null;
  check("Pinnacle target: a spread gap asks for spreads (and only what has a gap)", spOut && JSON.stringify(gapMarketsSoon({ ...g, books: spOut }, { now })) === '["spreads"]', spOut && gapMarketsSoon({ ...g, books: spOut }, { now }));
  check("Pinnacle URL names the markets (1 credit each)", /markets=h2h,spreads&/.test(oddsUrl("basketball_nba", ["h2h", "spreads"])) && /markets=h2h&/.test(oddsUrl("basketball_nba")));
  check("odds keys: soccer by league, others by sport", oddsKeyFor("Soccer", "eng.1") === "soccer_epl" && oddsKeyFor("Soccer", "hon.1") === null && oddsKeyFor("NBA") === "basketball_nba"); }

// ---- BeSoccer: soccer's other leagues ----
{ const B = await import("../src/besoccer.js"), rd = f => readFileSync(join(root, "tests/fixtures/besoccer", f), "utf8");
  const gq = B.parseBsMatch(rd("guad.html"), "guadalajara/cdsc-cruz-azul/2027280846", at);
  check("BeSoccer: teams, kickoff (with its time zone) and status from the page", gq && gq.home === "Chivas Guadalajara" && gq.away === "Cruz Azul" && gq.t === "2026-12-14T02:07:00.000Z" && gq.status === "scheduled", gq);
  check("BeSoccer: five books' 1X2 as American odds, keyed like the other feeds", Object.keys(gq.books).length === 5 && gq.books.draftkings.ml.home === 115 && gq.books.bet365.ml.draw === 275 && gq.books.fanduel.src === "bs", gq.books);
  const pt = B.parseBsMatch(rd("porto.html"), "fc-porto/cf-estrela-de-amadora/202734047", at);
  check("BeSoccer: a book with no prices posted is left out", Object.keys(pt.books).length === 4 && !pt.books.fanduel);
  check("BeSoccer: a game no book prices has no books", Object.keys(B.parseBsMatch(rd("tampere.html"), "a/b/1", at).books).length === 0);
  check("BeSoccer: the match list gives match paths", B.bsMatchPaths(rd("live.html")).length >= 3);
  check("BeSoccer: a bot check is recognised (and the job stops)", B.bsBlocked(200, "<html><title>Client Challenge</title></html>") && B.bsBlocked(403, "") && !B.bsBlocked(200, rd("guad.html")));
  const c3 = consensus(gq.books, { now: Date.parse(at) + 60e3, maxAge: 45 * 60e3 });
  check("BeSoccer books give a three-way fair price", c3.fair.ml.n === 5 && c3.fair.ml.draw > 0.2 && Math.abs(c3.fair.ml.home + c3.fair.ml.away + c3.fair.ml.draw - 1) < 1e-6, c3.fair.ml);
  check("odds keys: more soccer leagues map to The Odds API (for Pinnacle)", oddsKeyFor("Soccer", "ned.1") === "soccer_netherlands_eredivisie" && oddsKeyFor("Soccer", "por.1") === "soccer_portugal_primeira_liga"); }

// ---- price alerts on the v7 standard ----
{ const A = await import("../src/alerts.js"), now = Date.parse(at) + 60e3, c = consensus(e1.books, { now, maxAge: 45 * 60e3 }), F = c.fair;
  const kc = p => Math.max(0.01, Math.round((p - 0.05) * 100) / 100);        // an ask far enough under fair to clear 2% with the fee
  const snap = { ml: { home: [0.3, kc(F.ml.home)], away: [0.3, 0.99], tie: null }, spr: { home: [], away: [] }, tot: [[F.tot.line, 0.4, kc(F.tot.over)]] };
  const g = A.kalshiGaps(snap, c);
  check("alerts: a Kalshi moneyline 2%+ under the books' fair price (fee in)", g.some(x => x.market === "ML" && x.side === "home" && x.ev >= 0.02 && x.books >= 6), g);
  check("alerts: a total with only 4 books on its line is not an alert", !g.some(x => x.market === "TOT"), g);
  const g2 = A.kalshiGaps(snap, { ...c, fair: { ...F, tot: { ...F.tot, n: 7 } } });
  check("alerts: a total at the fair line with 7 books is", g2.some(x => x.market === "TOT" && x.side === "over" && x.line === F.tot.line), g2);
  check("alerts: a fairly priced side is not an alert", !g.some(x => x.side === "away"));
  check("alerts: too few books = no alerts (no sharp book)", A.kalshiGaps(snap, { ...c, fair: { ...F, ml: { ...F.ml, n: 4 }, tot: { ...F.tot, n: 4 } }, sharp: [] }).length === 0);
  check("alerts: 4 books with Pinnacle = alerts", A.kalshiGaps(snap, { ...c, fair: { ...F, ml: { ...F.ml, n: 4 } }, sharp: ["pinnacle"] }).some(x => x.market === "ML"));
  check("alerts: a longshot is never an alert", A.kalshiGaps({ ml: { home: [0.01, 0.05], away: [0.9, 0.95], tie: null } }, { fair: { ml: { home: 0.2, away: 0.8, n: 8 } }, sharp: [] }).length === 0);
  check("alerts: Kalshi spread ask read like the page (a minus line is YES on that team)", A.kalshiBetAsk({ spr: { home: [[3.5, 0.4, 0.45]], away: [] } }, { market: "SPR", side: "home", line: -3.5 }) === 0.45 && A.kalshiBetAsk({ spr: { home: [[3.5, 0.4, 0.45]], away: [] } }, { market: "SPR", side: "away", line: 3.5 }) === 0.6); }

// ---- Dec 13: watch the books: price alerts at any book (or Kalshi), and graded news alerts ----
{ const A = await import("../src/alerts.js"), now = Date.parse(at) + 60e3, c = consensus(e1.books, { now, maxAge: 45 * 60e3 });
  const titles = Object.fromEntries(Object.entries(e1.books).map(([k, b]) => [k, b.title]));
  const plain = A.bookGaps(c, null, titles);
  check("book gaps: anything flagged really is 2%+ over fair", plain.every(x => x.ev >= 0.02));
  const hot = { ...c, best: { ...c.best, homeML: { price: Math.round(100 * (1.06 / c.fair.ml.home - 1)), book: "draftkings" } } };
  const g = A.bookGaps(hot, null, titles);
  check("book gaps: the best book 2%+ over the fair price is an alert, named by its book", g.some(x => x.market === "ML" && x.side === "home" && x.venue === "DraftKings" && x.ev >= 0.05 && x.books >= 6), g);
  const ks = { ml: { home: [0.3, Math.round((c.fair.ml.home - 0.06) * 100) / 100], away: [0.3, 0.99], tie: null } };
  const gk = A.bookGaps(c, ks, titles);
  check("book gaps: a cheap Kalshi price is never an alert (books only, Dec 14)", !gk.some(x => x.venue === "Kalshi") && gk.length === plain.length, gk);
  const t0 = Date.parse("2026-12-12T18:00:00Z"), iso = m => new Date(t0 + m * 60e3).toISOString();
  const game = { hist: [[iso(-60), 0.55, 0.45, null], [iso(-5), 0.55, 0.45, null], [iso(30), 0.548, 0.452, null]] };
  const fl = { at: iso(0), from: "Questionable", to: "Out" };
  const nb = A.newsBooks(fl, game, "home", t0 + 40 * 60e3);
  check("news: the books' fair before and after the change; under 1.5 points = not priced in", nb && nb.before === 0.55 && nb.now === 0.548 && nb.unmoved === true && nb.src === "books", nb);
  check("news: a key player out favours the other side", A.newsSide(fl, "home") === "away" && A.newsSide({ from: "Out", to: "off the report (available)" }, "home") === "home");
  const e = { sport: "NBA", bet: "away", price: 120, fairAt: 0.45, closeFair: 0.49, unmoved: true };
  const gr = A.gradeNews(e, { as: 101, hs: 99 }, e.closeFair);
  check("news graded: the favoured side won at +120, and the close moved its way (CLV +7.8%)", gr.res === "W" && gr.u === 1.2 && Math.abs(gr.clv - 0.078) < 1e-9, gr);
  const st = A.newsStats({ a: { ...e, ...gr }, b: { ...e, unmoved: false, res: "L", u: -1, clv: -0.02, closeFair: 0.44 } });
  check("news stats: record, CLV, how often the books moved the news' way, unmoved split; not proven at 2", st.n === 2 && st.units === 0.2 && st.movedWay === 50 && st.unmoved.n === 1 && st.proven === false, st); }

// ---- recalibration (Platt) ----
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const xs = [];
for (let i = 0; i < 3000; i++) { const p = 0.1 + 0.8 * rnd(), lo = Math.log(p / (1 - p)), truth = 1 / (1 + Math.exp(-(0.6 * lo - 0.15))); xs.push([p, rnd() < truth ? 1 : 0]); }
const cal = E.fitPlatt(xs);
check("Platt: finds an overconfident model (slope under 1)", cal && cal.b > 0.4 && cal.b < 0.8, cal);
check("Platt: needs 200 graded sides", E.fitPlatt(xs.slice(0, 150)) === null);
T.setLearned("NBA", { cal: { ML: cal } });
check("calP: a 70% model chance comes down", E.calP("NBA", "ML", 0.7) < 0.67 && E.calP("NBA", "SPR", 0.7) === 0.7, E.calP("NBA", "ML", 0.7));

// ---- the v7 gate ----
T.setLearned("NBA", {});
const mk = (o) => ({ key: "ml-home", market: "ML", side: "home", line: null, odds: 110, fair: 0.5, wc: 0.52, push: 0, ev: 0.05, ...o });
const recF = n => ({ mkt: { fair: { ml: { home: 0.5, away: 0.5, n }, sp: { line: 3.5, home: 0.5, n }, tot: { line: 220.5, over: 0.5, n } } } });
const g1 = E.v7Gap(mk(), recF(8), "NBA");
check("price gap: +110 against a 50% fair price is 5% EV, quarter-Kelly stake under the 1u cap", Math.abs(g1.mev - 0.05) < 1e-9 && g1.fairN === 8 && g1.mStake > 0 && g1.mStake <= E.V7.stakeCap, g1);
check("price gap: fewer than 6 fresh books = no fair price", E.v7Gap(mk(), recF(4), "NBA").mev === null);
check("price gap: 4 books with Pinnacle among them = a fair price", E.v7Gap(mk(), { mkt: { ...recF(4).mkt, sharpBooks: ["pinnacle"] } }, "NBA").mev != null);
check("price gap: 4 books with only a softer 'sharp' (CRIS) = no fair price", E.v7Gap(mk(), { mkt: { ...recF(4).mkt, sharpBooks: ["cris"] } }, "NBA").mev === null);
check("price gap: 3 books even with Pinnacle = no fair price", E.v7Gap(mk(), { mkt: { ...recF(3).mkt, sharpBooks: ["pinnacle"] } }, "NBA").mev === null);
check("price gap: stale books = no fair price", E.v7Gap(mk(), { mkt: { ...recF(8).mkt, booksStale: true } }, "NBA").mev === null);
check("price gap: a spread only against the fair line (same number)", E.v7Gap(mk({ key: "sp-away", market: "SPR", side: "away", line: 3.5 }), recF(8), "NBA").mev != null && E.v7Gap(mk({ key: "sp-away", market: "SPR", side: "away", line: 4.5 }), recF(8), "NBA").mev === null);
check("price gap: home spread -3.5 matches the away +3.5 fair line", E.v7Gap(mk({ key: "sp-home", market: "SPR", side: "home", line: -3.5 }), recF(8), "NBA").mev != null);
const bar = (o, sp = "NBA") => { const b = mk(o); Object.assign(b, E.v7Gap(b, recF(8), sp)); return E.pickBarV7(b, sp); };
for (const sp of ["NBA", "CBB", "CBBW", "NHL", "Soccer"]) check(`longshot floor in every sport (${sp})`, /Longshot/.test(bar({ fair: 0.2, odds: 450 }, sp)?.why || "") && !bar({ fair: 0.2, odds: 450 }, sp).practice);
check("under the 2% gap: no pick", /under the 2% bar/.test(bar({ odds: -102 })?.why || ""), bar({ odds: -102 }));
check("model against the side: no pick", /against this side/.test(bar({ wc: 0.40 })?.why || ""));
check("no closing-line proof yet: practice pick", bar({})?.practice === true && /Practice pick/.test(bar({}).why));
T.setLearned("NBA", { clv7: { ML: { n: 60, mean: -0.004 } } });
check("v7 CLV still negative after 60 bets: practice", bar({})?.practice === true);
T.setLearned("NBA", { clv7: { ML: { n: 60, mean: 0.006, se: 0.002 } } });
check("v7 CLV proven, the gap at Kalshi: official", bar({ venue: "kalshi" }) === null);
check("Dec 13: beating the books: a proven gap at a book is official, whatever Kalshi's price", bar({ book: "FanDuel", kOdds: -102 }) === null);
check("Dec 13: ...and when Kalshi doesn't list the bet at all", bar({ book: "FanDuel" }) === null);
check("v7 CLV proven, a book has the best price but Kalshi clears 2% too: official", bar({ book: "FanDuel", kOdds: 106 }) === null);
{ const g = E.v7Gap(mk({ kOdds: 106 }), recF(8), "NBA"); check("Kalshi's own gap and stake are worked out", Math.abs(g.kmev - 0.03) < 1e-9 && g.kStake > 0, g); }
{ const g = E.v7Gap(mk(), recF(8), "NBA"); check("the price it becomes a bet at: a 2% gap over 50% is +104", g.need7 === 104, g.need7); }
{ const c = E.algoCallV7([mk({ odds: 112 })], recF(8).mkt, "NBA"); check("deep dive: the same v7 gate as the slate (a proven market's gap at a book is official)", c.kind === "official" && c.g === "B", c); }
{ T.setLearned("NBA", {}); const c = E.algoCallV7([mk({ odds: 112 })], recF(8).mkt, "NBA"); check("deep dive: an unproven market's gap is practice", c.kind === "practice" && /Practice pick/.test(c.why), c); T.setLearned("NBA", { clv7: { ML: { n: 60, mean: 0.006, se: 0.002 } } }); }
{ const c = E.algoCallV7([mk({ odds: -105 })], recF(8).mkt, "NBA"); check("deep dive: under the gap bar is a pass with the reason", c.kind === "pass" && /2% bar/.test(c.why), c); }
{ const L = E.callLines([mk({ odds: 112 })], { priced: recF(8).mkt }, true, "NBA", recF(8).mkt); check("deep dive text: the model's view is labelled a check, the call is v7", /Model's view/.test(L[0]) && /Best bet \(v7\)/.test(L[1]), L); }
check("proof is per market (spreads still practice)", bar({ key: "sp-away", market: "SPR", side: "away", line: 3.5 })?.practice === true);
T.setLearned("NBA", { clv7: { ML: { n: 60, mean: 0.006, se: 0.002 } }, bench: ["ML"] });
check("a benched market stays off", /benched/.test(bar({})?.why || "") && !bar({}).practice);
check("grades: A needs a 5% gap and 10 books", E.gradeV7({ mev: 0.06, fairN: 12 }) === "A" && E.gradeV7({ mev: 0.06, fairN: 8 }) === "B" && E.gradeV7({ mev: 0.021, fairN: 8 }) === "C" && E.gradeV7({ mev: 0 }) === "PASS");

// ---- practice picks are logged with their entry, but not as the official pick ----
const rec = { key: "NBA|2099-01-01|AAA@BBB", sport: "NBA", day: "2099-01-01", time: "7:00 PM", pick: null, practice: "ml-home", plays: [{ key: "ml-home", market: "ML", side: "home", odds: 110, ev: 0.05, edge: 2 }] };
const en = T.entryOf(rec);
check("practice: entry logged, tagged v7 + practice", en && en.v === 7 && en.practice === true && en.key === "ml-home", en);
const en2 = T.entryOf({ ...rec, pick: "ml-home", practice: undefined });
check("official: entry tagged v7, not practice", en2 && en2.v === 7 && !en2.practice);
check("no pick and no practice: no entry", T.entryOf({ ...rec, practice: undefined }) === null);
// learnFrom: v7 CLV counts v7 entries only
const games = {};
for (let i = 0; i < 70; i++) games[`NBA|2026-12-0${(i % 9) + 1}|A${i}@B${i}`] = { sport: "NBA", away: { abbr: `A${i}`, name: `A${i}` }, home: { abbr: `B${i}`, name: `B${i}` }, day: `2026-12-0${(i % 9) + 1}`, result: { as: 100, hs: 101 }, p: { h: 0.5, a: 0.5 }, proj: { total: 220, margin: 1, rawTotal: 220, rawMargin: 1 }, mkt: { homeML: -110, awayML: -110, total: 220, awaySpread: 1 }, plays: [], entries: [{ v: i < 55 ? 7 : undefined, market: "ML", clv: i < 55 ? 0.01 : -0.2, u: 1, res: "W" }] };
const L = E.learnFrom(games, "NBA");
check("learnFrom: v7 CLV from v7 entries only", L.clv7 && L.clv7.ML.n === 55 && L.clv7.ML.mean > 0, L.clv7);

// live practice: logged on the record, graded on the final, summed by learnFrom; nothing in progress = nothing logged
check("live practice: no games in progress, nothing logged", T.trackLive({ live: [] }, "NBA", []) === 0);
mem.clear();
{ const k = "NBA|2099-02-01|AAA@BBB";
  T.trackUpsert({ key: k, sport: "NBA", day: "2099-02-01", time: "7:00 PM", source: "slate", at: Date.now(), away: { abbr: "AAA" }, home: { abbr: "BBB" }, p: { h: 0.5, a: 0.5 }, mkt: {}, plays: [], pick: null });
  Object.assign(T.trackLoad().games[k], { livePrac: [{ key: "ml-home", market: "ML", side: "home", line: null, odds: 150, wc: 0.5, ask: 0.38, edge: 12 }, { key: "tot-over", market: "TOT", side: "over", line: 210.5, odds: -120, wc: 0.6, ask: 0.53, edge: 7 }] });
  T.trackGrade(k, 100, 104);
  const lp = T.trackLoad().games[k].livePrac;
  check("live practice graded on the final at Kalshi's price", lp[0].res === "W" && Math.abs(lp[0].u - 1.5) < 1e-9 && lp[1].res === "L" && lp[1].u === -1, lp); }

// outside tickets: a draft leg read off a screenshot finds its game on the board
{ const soon = new Date(Date.now() + 3600e3).toISOString(), tm = (abbr, full, nick, loc) => ({ name: nick, full, abbr, nick, loc });
  const rows = [{ sport: "NBA", league: "nba", id: "9", date: soon, state: "pre", away: tm("NYK", "New York Knicks", "Knicks", "New York"), home: tm("MIA", "Miami Heat", "Heat", "Miami") },
    { sport: "NFL", league: "nfl", id: "7", date: soon, state: "pre", away: tm("BUF", "Buffalo Bills", "Bills", "Buffalo"), home: tm("KC", "Kansas City Chiefs", "Chiefs", "Kansas City") }];
  const a = E.matchOutsideLeg({ kind: "prop", matchup: "New York Knicks @ Miami Heat", prop: { player: "Jalen Brunson", stat: "points", side: "over", line: 27.5 } }, rows);
  check("outside: a prop finds its game from the ticket's game line", a && a.eventId === "9" && a.market === "prop" && a.prop.line === 27.5, a);
  const b = E.matchOutsideLeg({ kind: "team", text: "Kansas City Chiefs -3.5", matchup: "Buffalo Bills @ Kansas City Chiefs" }, rows);
  check("outside: a spread finds its game and side", b && b.eventId === "7" && b.market === "spread" && b.side === "home" && b.line === -3.5, b);
  const c = E.matchOutsideLeg({ kind: "team", text: "Buffalo Bills / Kansas City Chiefs Over 47.5", matchup: "Buffalo Bills @ Kansas City Chiefs" }, rows);
  check("outside: a game total", c && c.eventId === "7" && c.market === "total" && c.side === "over" && c.line === 47.5, c);
  check("outside: nothing on the board = no match", E.matchOutsideLeg({ kind: "team", text: "Dallas Cowboys ML" }, rows) === null); }

// Kalshi: a phone whose clock is 42 seconds behind still gets through (signed on Kalshi's clock, retried once)
{ const kp = await crypto.subtle.generateKey({ name: "Ed25519" }, false, ["sign", "verify"]), rec = { key: kp.privateKey, kind: "ed25519", keyId: "k1", env: "live" };
  const kalshiClock = () => Date.now() + 42000, seen = [], realFetch = globalThis.fetch;
  globalThis.fetch = async (url, o = {}) => { const ts = Number(o.headers["KALSHI-ACCESS-TIMESTAMP"]); seen.push(ts); const ok = Math.abs(ts - kalshiClock()) < 5000;
    return new Response(JSON.stringify(ok ? { balance: 100 } : { error: { message: "stale timestamp" } }), { status: ok ? 200 : 401, headers: { "x-from-kalshi": "1", "x-kalshi-date": new Date(kalshiClock()).toUTCString() } }); };
  try { const j = await E.kalshiCall(rec, "GET", "portfolio/balance"); check("Kalshi: a 42-second clock gap is fixed by itself (one retry on Kalshi's clock)", j.balance === 100 && seen.length === 2 && Math.abs(seen[1] - kalshiClock()) < 3000, seen); }
  catch (e) { check("Kalshi: a 42-second clock gap is fixed by itself", false, String(e.message)); }
  seen.length = 0;
  try { await E.kalshiCall(rec, "GET", "portfolio/balance"); check("Kalshi: the next call is signed on Kalshi's clock straight away", seen.length === 1); } catch (e) { check("Kalshi: next call", false, e.message); }
  globalThis.fetch = realFetch; }

// the slate: rankSlate prices every bet against the books and picks by the gap. Eight fresh books, seven at -110/-110 and
// one (BetMGM) at +110/-130 on the home side. Hand work: home fair is about 0.495 (seven halves and one 0.457), so +110
// is a gap of 0.495 x 2.1 - 1 = about +4%: under the 10% bad-listing bar, over the 2% bar, and no market is proven yet.
{ T.setLearned("NBA", null); mem.clear();
  const fresh = new Date().toISOString(), bk = (h, a, title = "b") => ({ title, at: fresh, u: fresh, ml: { home: h, away: a } });
  const books = { dk: bk(-110, -110), fd: bk(-110, -110), cz: bk(-110, -110), br: bk(-110, -110), px: bk(-110, -110), es: bk(-110, -110), fn: bk(-110, -110), williamhill_us: bk(110, -130, "BetMGM") };
  T.BOOKS_SET("NBA", { 77: { books, at: fresh } });
  const tm = (abbr, name) => ({ abbr, name, gpg: 114, ga: 114, gp: 20, rec: "10-10" });
  const slate = T.rankSlate([{ id: "77", date: new Date(Date.now() + 3600e3).toISOString(), state: "pre", away: tm("AAA", "Away Hoops"), home: tm("BBB", "Home Hoops"), mkt: { homeML: -110, awayML: -110, awaySpread: 0, total: 228 } }], "NBA");
  const r = slate.rows[0], hm = r.bets.find(b => b.key === "ml-home");
  check("rankSlate: the bet is priced at the best book and its gap read against the books' fair (about +4%)", hm && hm.odds === 110 && hm.book === "BetMGM" && hm.mev > 0.03 && hm.mev < 0.05 && hm.fairN === 8, hm && { odds: hm.odds, book: hm.book, mev: hm.mev, n: hm.fairN });
  check("rankSlate: with no closing-line proof the gap is a practice pick, never the official one", r.status === "pass" && r.practice?.key === "ml-home" && slate.best === null && slate.counts.bet === 0, { status: r.status, practice: r.practice?.key });
  check("rankSlate: Kalshi does not price the bet (no Kalshi venue or price on it)", hm.venue !== "kalshi" && !("kOdds" in hm), hm);
  check("the record keeps the practice pick apart from the official pick", T.entryOf({ key: "k", sport: "NBA", day: "2099-01-01", pick: null, practice: r.practice.key, plays: [{ ...hm, key: "ml-home" }] })?.practice === true); }
console.log(`v7: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
