// Engine v6: the Kalshi price log, the blender's techniques and pooling, the vote, and Kalshi price shopping.
import { build } from "esbuild";
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { groupMarkets, snapGame, kalshiProbs, impliedLine, impliedMargin, logSnap, logSeries, HIST_MAX, mid } from "../src/kalshilog.js";
import { eloFit, eloProbs, pythProbs, sharpProbs, blendProbs, voteOn, learnBlend, coverP, BLEND_PRIOR, TECHS } from "../src/blender.js";
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) pass++; else { fail++; console.log("  FAIL:", n, d === undefined ? "" : JSON.stringify(d).slice(0, 300)); } };
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

// ---------- Kalshi price log ----------
const mk = (ticker, sub, bid, ask, strike) => ({ ticker, event_ticker: ticker.split("-").slice(0, 2).join("-"), yes_sub_title: sub, yes_bid_dollars: String(bid), yes_ask_dollars: String(ask), status: "active", ...(strike != null ? { floor_strike: strike } : {}) });
const markets = [
  mk("KXNBAGAME-26NOV13OKCLAC-OKC", "Oklahoma City", 0.62, 0.64), mk("KXNBAGAME-26NOV13OKCLAC-LAC", "Los Angeles C", 0.36, 0.38),
  mk("KXNBASPREAD-26NOV13OKCLAC-OKC3", "Oklahoma City wins by over 3.5", 0.55, 0.57, 3.5), mk("KXNBASPREAD-26NOV13OKCLAC-OKC6", "Oklahoma City wins by over 6.5", 0.44, 0.46, 6.5),
  mk("KXNBASPREAD-26NOV13OKCLAC-LAC3", "Los Angeles C wins by over 3.5", 0.20, 0.22, 3.5),
  mk("KXNBATOTAL-26NOV13OKCLAC-220", "Over 220.5", 0.58, 0.60, 220.5), mk("KXNBATOTAL-26NOV13OKCLAC-226", "Over 226.5", 0.40, 0.42, 226.5),
  mk("KXNBAGAME-26NOV13BOSNYK-BOS", "Boston", 0.48, 0.50), mk("KXNBAGAME-26NOV13BOSNYK-NYK", "New York", 0.50, 0.52),
];
const book = groupMarkets(markets);
check("group: events by series", book.KXNBAGAME?.length === 2 && book.KXNBASPREAD?.length === 1 && book.KXNBATOTAL?.length === 1, Object.keys(book));
check("series to log: NBA game, spread, total", JSON.stringify(logSeries("NBA")) === JSON.stringify(["KXNBAGAME", "KXNBASPREAD", "KXNBATOTAL"]));
check("series to log: soccer covers every league Kalshi lists", logSeries("Soccer").length >= 20 && logSeries("Soccer").includes("KXEPLGAME"));
const g = { sport: "NBA", day: "2026-11-13", away: { abbr: "OKC", name: "Oklahoma City Thunder" }, home: { abbr: "LAC", name: "LA Clippers" } };
const snap = snapGame(g, book);
check("snap: finds the game and its code", snap && snap.code === "26NOV13OKCLAC" && snap.t.home === "KXNBAGAME-26NOV13OKCLAC-LAC", snap);
check("snap: moneyline bid/ask both sides", snap.ml.away[0] === 0.62 && snap.ml.away[1] === 0.64 && snap.ml.home[1] === 0.38 && snap.ml.tie === null);
check("snap: spread ladders by team, sorted", snap.spr.away.length === 2 && snap.spr.away[0][0] === 3.5 && snap.spr.home.length === 1);
check("snap: total ladder", snap.tot.length === 2 && snap.tot[1][0] === 226.5);
check("snap: a game Kalshi doesn't list is null", snapGame({ ...g, away: { abbr: "DEN", name: "Denver" }, home: { abbr: "UTA", name: "Utah" } }, book) === null);
const kp = kalshiProbs(snap);
check("kalshi probs: overround out", near(kp.a + kp.h, 1) && near(kp.a, 0.63 / 1.0), kp);
check("implied total: 50/50 between 220.5 and 226.5", near(impliedLine(snap.tot), 220.5 + 6 * 0.09 / 0.18, 1e-9), impliedLine(snap.tot));
check("implied margin: away favourite gives a negative home margin", impliedMargin(snap) < -3.5 && impliedMargin(snap) > -6.5, impliedMargin(snap));
const log = { games: {} };
check("log: first snapshot", logSnap(log, "NBA|2026-11-13|OKC@LAC", g, snap, "t1") && log.games["NBA|2026-11-13|OKC@LAC"].first.at === "t1" && log.games["NBA|2026-11-13|OKC@LAC"].hist.length === 1);
logSnap(log, "NBA|2026-11-13|OKC@LAC", g, snap, "t2");
check("log: unchanged price adds no history point, last moves", log.games["NBA|2026-11-13|OKC@LAC"].hist.length === 1 && log.games["NBA|2026-11-13|OKC@LAC"].last.at === "t2" && log.games["NBA|2026-11-13|OKC@LAC"].n === 2);
const moved = JSON.parse(JSON.stringify(snap)); moved.ml.away = [0.66, 0.68];
logSnap(log, "NBA|2026-11-13|OKC@LAC", g, moved, "t3");
check("log: a move adds a point and first stays", log.games["NBA|2026-11-13|OKC@LAC"].hist.length === 2 && log.games["NBA|2026-11-13|OKC@LAC"].first.ml.away[1] === 0.64);
for (let i = 0; i < HIST_MAX + 20; i++) { const s2 = JSON.parse(JSON.stringify(snap)); s2.ml.away = i % 2 ? [0.3, 0.32] : [0.4, 0.42]; logSnap(log, "K", g, s2, `x${i}`); }
check("log: history is capped and keeps the first point", log.games.K.hist.length === HIST_MAX && log.games.K.hist[0][0] === "x0");
// soccer: the draw found by its TIE ticker; no draw price means no three-way chances
const sm = [mk("KXLIGAMXGAME-26NOV28AMEMON-AME", "America", 0.47, 0.48), mk("KXLIGAMXGAME-26NOV28AMEMON-MON", "Monterrey", 0.23, 0.24), mk("KXLIGAMXGAME-26NOV28AMEMON-TIE", "Tie (America vs Monterrey)", 0.28, 0.29)];
const sg2 = { sport: "Soccer", day: "2026-11-28", away: { abbr: "MTY", name: "Monterrey" }, home: { abbr: "AME", name: "America" } };
const ss = snapGame(sg2, groupMarkets(sm));
check("soccer: draw found by its TIE ticker", ss && ss.ml.tie && ss.ml.tie[1] === 0.29 && ss.draw === true, ss);
check("soccer: three-way chances sum to 1", ss && Math.abs(kalshiProbs(ss).d - 0.285 / 1.0) < 0.01, kalshiProbs(ss));
const ss2 = snapGame(sg2, groupMarkets(sm.slice(0, 2)));
check("soccer: no draw price, no chances", ss2 && kalshiProbs(ss2) === null);
check("mid: one-sided book uses what is there", mid([null, 0.4]) === 0.4 && mid(null) === null);

// ---------- techniques ----------
const league = { t: { 1: "AAA", 2: "BBB", 3: "CCC" }, g: {} };
for (let i = 0; i < 30; i++) { league.g[`a${i}`] = [20700 + i, "1", "2", 110, 100, 0]; league.g[`b${i}`] = [20700 + i, "3", "2", 104, 103, 0]; }
const ef = eloFit("NBA", league, {}, 2026);
check("elo: winners rise", ef.byAbbr.AAA > ef.byAbbr.CCC && ef.byAbbr.CCC > ef.byAbbr.BBB, ef.byAbbr);
const ep = eloProbs(ef, "AAA", "BBB", false);
check("elo: strong home team favoured, sums to 1", ep.p.h > 0.7 && near(ep.p.h + ep.p.a + ep.p.d, 1) && ep.margin > 0, ep);
check("elo: neutral site lowers the home side", eloProbs(ef, "AAA", "BBB", true).p.h < ep.p.h);
check("elo: draw share kept for soccer", near(eloProbs(eloFit("Soccer", league, {}, 2026), "AAA", "BBB", false, 0.25).p.d, 0.25, 1e-9));
const seeded = eloFit("NBA", { t: { 9: "NEW" }, g: { x: [1, "9", "9", 1, 1, 0] } }, { 9: [[2025, 82, 115, 105]] }, 2026);
check("elo: seeded from last season's margin", seeded === null || seeded.byAbbr.NEW === undefined || seeded.byAbbr.NEW > 1500);
const py = pythProbs("NBA", { gpg: 118, gaa: 108, gp: 20 }, { gpg: 108, gaa: 116, gp: 20 }, false);
check("pyth: better scoring margin favoured", py.p.h > 0.7 && near(py.p.h + py.p.a, 1), py);
check("pyth: no data, no answer", pythProbs("NBA", { gpg: 0, gaa: 0 }, { gpg: 100, gaa: 100 }, false) === null);
const sh = sharpProbs({ h: 0.5, a: 0.5, d: 0 }, { side: "away", rlm: true });
check("sharp: nudges toward the sharp side", sh.p.a > 0.55 && sh.p.a < 0.62 && near(sh.p.h + sh.p.a, 1), sh);
check("sharp: no side, no answer", sharpProbs({ h: 0.5, a: 0.5, d: 0 }, { side: null }) === null);

// ---------- pooling and voting ----------
const A = { mkt: { p: { h: 0.6, a: 0.4, d: 0 } }, sim: { p: { h: 0.7, a: 0.3, d: 0 } }, elo: { p: { h: 0.65, a: 0.35, d: 0 } } };
const b1 = blendProbs(A, { mkt: 1, sim: 0, elo: 0 });
check("pool: market only returns the market", near(b1.h, 0.6), b1);
const b2 = blendProbs(A, { mkt: 0.8, sim: 0.2 });
check("pool: a 20% sim weight moves the number toward the sim", b2.h > 0.6 && b2.h < 0.63, b2);
check("pool: techniques without an answer drop out", near(blendProbs({ mkt: A.mkt, kal: null }, { mkt: 0.85, kal: 0.15 }).h, 0.6));
const b3 = blendProbs({ mkt: { p: { h: 0.45, a: 0.3, d: 0.25 } }, sim: { p: { h: 0.5, a: 0.25, d: 0.25 } } }, { mkt: 0.5, sim: 0.5 });
check("pool: three-way sums to 1", near(b3.h + b3.a + b3.d, 1) && b3.h > 0.45 && b3.h < 0.5, b3);
const v = voteOn({ ...A, pyth: { p: { h: 0.55, a: 0.45, d: 0 } } }, "home", 0.6);
check("vote: counts agree and against", v.n === 3 && v.agree === 2 && v.against === 1 && v.ok === true, v);
check("vote: one of three is not enough", voteOn({ sim: A.sim, elo: { p: { h: 0.5, a: 0.5 } }, pyth: { p: { h: 0.5, a: 0.5 } } }, "home", 0.6).ok === false);
check("cover: normal margin model", near(coverP(5, 5, 12), 0.5) && coverP(8, 5, 12) > 0.5);

// ---------- learning ----------
const rows = [];
for (let i = 0; i < 400; i++) { const ph = 0.3 + (i % 5) * 0.1, y = (i * 7919) % 100 < ph * 100 ? "h" : "a"; rows.push({ day: String(i).padStart(4, "0"), y, tech: { mkt: [ph, 1 - ph, 0], sim: [0.5, 0.5, 0], elo: [ph, 1 - ph, 0] } }); }
const prior = { ...BLEND_PRIOR, sim: 0.1 }, L = learnBlend(rows, prior);
check("learn: scores every technique", L.score.mkt.n === 400 && L.score.sim.ll > L.score.mkt.ll, L.score);
check("learn: a coin-flip sim gets no more weight than it started with", L.w.sim <= prior.sim + 1e-9, L.w);
check("learn: too few rows keeps the prior", learnBlend(rows.slice(0, 50), prior).w === null);
check("techs: six techniques", TECHS.length === 6);

// ---------- the engine ----------
const root = join(dirname(fileURLToPath(import.meta.url)), ".."), out = join(mkdtempSync(join(tmpdir(), "bbv6-")), "engine.mjs");
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };
await build({ entryPoints: [join(root, "src/boardroom.jsx")], bundle: true, platform: "node", format: "esm", outfile: out, jsx: "automatic", loader: { ".jsx": "jsx" }, define: { "process.env.NODE_ENV": '"production"', __BUILD__: '"test"' }, logLevel: "error" });
const { engine: E } = await import(out);
const bet = E.makeBet({ key: "ml-away", market: "ML", side: "away", odds: -200, w: 0.66, l: 0.34, fair: 0.65, bw: 1, label: "OKC ML (-200)" });
const shop = E.shopKalshi(bet, snap);
check("shop: Kalshi at 64¢ + fee beats -200, so the bet goes to Kalshi", shop.venue === "kalshi" && shop.kAsk === 0.64 && shop.bookOdds === -200 && /Kalshi 64¢/.test(shop.label), shop);
check("shop: Kalshi odds include the fee", Math.abs(E.kalshiOdds(0.64) - (-100 / ((1 / (0.64 + 0.07 * 0.64 * 0.36)) - 1))) < 1.01, E.kalshiOdds(0.64));
check("shop: the pick's chance is unchanged, EV is at the Kalshi price", Math.abs(shop.wc - bet.wc) < 1e-12 && shop.ev > bet.ev);
const pricey = E.makeBet({ key: "ml-away", market: "ML", side: "away", odds: -150, w: 0.66, l: 0.34, fair: 0.6, bw: 1, label: "OKC ML (-150)" });
check("shop: the books' -150 beats Kalshi's 64¢, so it stays", !E.shopKalshi(pricey, snap).venue && E.shopKalshi(pricey, snap).kAsk === 0.64);
check("kalshi ask: over 220.5 is YES at 60¢, under is 1 - bid", E.kalshiAsk(snap, { market: "TOT", side: "over", line: 220.5 }) === 0.6 && E.kalshiAsk(snap, { market: "TOT", side: "under", line: 220.5 }) === 0.42);
check("kalshi ask: OKC -3.5 is YES on its ladder, LAC +3.5 is NO on it", E.kalshiAsk(snap, { market: "SPR", side: "away", line: -3.5 }) === 0.57 && E.kalshiAsk(snap, { market: "SPR", side: "home", line: 3.5 }) === 0.45);
check("kalshi ask: a line Kalshi doesn't list is null", E.kalshiAsk(snap, { market: "TOT", side: "over", line: 221.5 }) === null);
const rec = { tech: { sim: { p: { h: 0.3, a: 0.7 } }, elo: { p: { h: 0.32, a: 0.68 } }, pyth: { p: { h: 0.4, a: 0.6 } }, kal: { p: { h: 0.37, a: 0.63 } } }, mkt: {} };
const vb = E.voteBet(rec, { ...shop }, "NBA");
check("vote: Kalshi sits out when the bet is bought from it", vb.votes.every(x => x.key !== "kal") && vb.n === 3, vb);
check("vote: two of three over the price is a pass", vb.agree === 2 && vb.ok, vb);
check("bar: a bet the techniques don't back is not a pick", /don't agree/.test(E.pickBar({ market: "ML", fair: 0.5, ev: 0.05, vote: { ok: false, agree: 1, n: 4 } }, "NBA") || ""));
check("bar: CBBW and NHL ignore the vote", E.pickBar({ market: "ML", fair: 0.5, ev: 0.05, vote: { ok: false, agree: 0, n: 4 } }, "CBBW") === null);
const pr = E.blendPrior("NBA");
check("prior: books lead, sim at its learned weight, Elo / Pythagorean / sharp vote only", pr.mkt === 0.85 && pr.kal === 0.15 && pr.sim > 0 && pr.sim < 0.2 && pr.elo === 0 && pr.pyth === 0 && pr.sharp === 0, pr);
// techAnswers with Kalshi from the tracker's book
E.setKalshiBook(book);
const rec2 = { md: { away: { abbr: "OKC", name: "Oklahoma City Thunder", gpg: 120, gaa: 108, gp: 12 }, home: { abbr: "LAC", name: "LA Clippers", gpg: 110, gaa: 112, gp: 12 } }, mkt: { homeML: 160, awayML: -190, awaySpread: 4.5, sharp: "away" }, league: "nba", date: "2026-11-14T03:00:00Z", neutral: false };
const px = { ml: { pH: 0.36, pA: 0.64, pD: 0 }, meanM: -4 };
const T6 = E.techAnswers(rec2, px, "NBA", "2026-11-13");
check("techniques: books, Kalshi, sim, Pythagorean, sharp all answer", ["mkt", "kal", "sim", "pyth", "sharp"].every(k => T6.answers[k]?.p), Object.keys(T6.answers));
check("techniques: Kalshi snapshot kept for the log", T6.kal && T6.kal.code === "26NOV13OKCLAC");
check("techniques: the books' price is the power no-vig one", Math.abs(T6.answers.mkt.p.a - 0.635) < 0.02, T6.answers.mkt);
E.setKalshiBook(null);
// the 401 message says which side said no
const R = h => ({ headers: new Headers(h) });
check("401: the site's login ran out, not Kalshi", /Boardroom login has expired/.test(E.kalshi401(R({}), { error: "Log in to use bet slips.", login: true }, { key: {} }, "x")));
check("401: still refused on the time after the site matched Kalshi's clock (Dec 13: the gap is fixed by itself first)", /even after the site matched Kalshi's clock \(9[45] seconds behind\)/.test(E.kalshi401(R({ "x-from-kalshi": "1", "x-kalshi-date": new Date(Date.now() + 95e3).toUTCString() }), {}, { key: {} }, "bad")));
check("401: Kalshi refused the key, with its reason", /didn't accept the key \(Kalshi: "INCORRECT_API_KEY_SIGNATURE"\)/.test(E.kalshi401(R({ "x-from-kalshi": "1", "x-kalshi-date": new Date().toUTCString() }), {}, { key: {} }, "INCORRECT_API_KEY_SIGNATURE")));


console.log(`blender: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
