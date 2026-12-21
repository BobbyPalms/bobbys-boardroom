// src/v7.js: the one home of the v7 gate (settings, gap, suspects, one side per market, the closing-line proof) and
// everything that reads it (the engine's pick bar, the price alerts, the Practice tab, the learned file).
import { build } from "esbuild";
import { mkdtempSync, readFileSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import * as M from "../src/v7.js";
import { DEFAULTS } from "../src/settings.js";
import { bookGaps, newsStats } from "../src/alerts.js";
import { compilePractice } from "../src/practice.js";
import { gapMarketsSoon, consensus, parseAN } from "../src/odds.js";
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) pass++; else { fail++; console.log("  FAIL:", n, d === undefined ? "" : JSON.stringify(d).slice(0, 300)); } };
const root = join(dirname(fileURLToPath(import.meta.url)), ".."), out = join(mkdtempSync(join(tmpdir(), "bbv7m-")), "engine.mjs");
const mem = new Map();
globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: () => null, length: 0 };
await build({ entryPoints: [join(root, "src/boardroom.jsx")], bundle: true, platform: "node", format: "esm", outfile: out, jsx: "automatic", loader: { ".jsx": "jsx" }, define: { "process.env.NODE_ENV": '"production"', __BUILD__: '"tracker"' }, logLevel: "error" });
const { engine: E, tracker: T } = await import(out);
const both = raw => { M.applySettings(raw); T.applySettings(raw); };   // the page's bundle carries its own copy of v7.js

// ---- settings ----
check("V7 starts at the defaults", Object.keys(DEFAULTS).every(k => M.V7[k] === DEFAULTS[k]), M.V7);
M.applySettings({ minGap: 0.03, clvMin: 9999, maxGap: "x" });
check("applySettings: a valid value lands, an out-of-range or junk one keeps the default", M.V7.minGap === 0.03 && M.V7.clvMin === DEFAULTS.clvMin && M.V7.maxGap === DEFAULTS.maxGap, M.V7);
M.applySettings(null);
check("applySettings(null) = back to the defaults, in place (same object)", M.V7.minGap === DEFAULTS.minGap && M.bookFreshMs() === DEFAULTS.bookFreshMin * 60e3);
M.applySettings({ bookFreshMin: 20 });
check("the book freshness minutes come from V7", M.bookFreshMs() === 20 * 60e3 && M.V7_ALERT.minGap === DEFAULTS.minGap);
M.applySettings({});

// ---- the gate decides differently once the settings change ----
{ T.setLearned("NBA", { clv7: { ML: { n: 60, mean: 0.006, se: 0.002 } } });
  const mk = o => ({ key: "ml-home", market: "ML", side: "home", line: null, odds: 105, fair: 0.5, wc: 0.52, push: 0, ev: 0.05, ...o });
  const rec = { mkt: { fair: { ml: { home: 0.5, away: 0.5, n: 8 } } } };
  const bar = o => { const b = mk(o); Object.assign(b, E.v7Gap(b, rec, "NBA")); return { b, x: E.pickBarV7(b, "NBA") }; };
  const a = bar();
  check("a 2.5% gap in a proven market is official at the default 2% bar", Math.abs(a.b.mev - 0.025) < 1e-9 && a.x === null, a);
  both({ minGap: 0.03 });
  const b3 = bar();
  check("minGap 0.03 turns the same 2.5% gap into a pass", /under the 3% bar/.test(b3.x?.why || "") && b3.x.practice === false, b3.x);
  check("a 6% gap is official at the default 10% cap", bar({ odds: 112 }).x === null);
  both({ maxGap: 0.05 });
  check("maxGap 0.05 makes the same 6% gap a bad listing", /too big to be real/.test(bar({ odds: 112 }).x?.why || ""));
  both({ clvMin: 70 });
  check("clvMin 70 sends a 60-bet market back to practice", bar().x?.practice === true);
  both({});
  check("...and back to official at the defaults", bar().x === null);
  T.setLearned("NBA", { clv7: { ML: { n: 60, mean: 0.006, se: 0.004 } } });
  check("a mean above zero with the lower bound below zero is not proven: practice", bar().x?.practice === true);
  T.setLearned("NBA", {});
  both({ liveEdge: 9 });
  check("liveEdge reaches the engine's live bets", E.LIVE_EDGE === 9);
  both({}); }
{ const g = { t: new Date(Date.now() + 30 * 60e3).toISOString() }, at = new Date().toISOString();
  const F = JSON.parse(readFileSync(join(root, "tests/fixtures/an_samples.json"), "utf8")), e1 = parseAN(F.nba[0], at), c = consensus(e1.books, { now: Date.now(), maxAge: 45 * 60e3 });
  const books = { ...e1.books, zz: { title: "Outlier", ml: { home: Math.round(100 * (1.03 / c.fair.ml.home - 1)), away: c.awayML }, at, u: at } };
  check("gapMarketsSoon defaults follow minGap: a ~3% gap pulls Pinnacle, then not at 5%", gapMarketsSoon({ ...g, books }).includes("h2h") && (M.applySettings({ minGap: 0.05 }), !gapMarketsSoon({ ...g, books }).includes("h2h")));
  M.applySettings({}); }

// ---- gap, suspects, one side per market ----
check("gapOf: the price gap when logged, else the old entry's ev", M.gapOf({ mev: 0.03, ev: 0.2 }) === 0.03 && M.gapOf({ ev: 0.04 }) === 0.04 && M.gapOf({}) === undefined);
check("isSuspect reads the gap: a 12% price gap is a bad listing even when the model's ev was 5%", M.isSuspect({ v: 7, mev: 0.12, ev: 0.05 }) && !M.isSuspect({ v: 7, mev: 0.05, ev: 0.3 }));
check("isSuspect: old entries (ev only) still work; other versions never", M.isSuspect({ v: 7, ev: 1.1 }) && !M.isSuspect({ v: 7, ev: 0.085 }) && !M.isSuspect({ v: 6, ev: 1.1 }) && !M.isSuspect(null));
{ const a = { v: 7, market: "ML", side: "away", at: 1 }, b = { v: 7, market: "ML", side: "home", at: 2 }, c = { v: 7, market: "TOT", side: "over", at: 3 }, bad = { v: 7, market: "ML", side: "away", at: 0, mev: 0.5 };
  const d = M.dupsOf([a, b, c]);
  check("dupsOf: the later opposite side of a market, nothing else", d.size === 1 && d.has(b));
  check("dupsOf: a bad listing doesn't block the other side", M.dupsOf([bad, b]).size === 0);
  check("opposesLogged: a new opposite side is blocked, the same side or another market isn't", M.opposesLogged([a], b) && !M.opposesLogged([a], { ...a, key: "x" }) && !M.opposesLogged([a], c) && !M.opposesLogged([bad], b));
  const k = { v: 7, market: "ML", side: "away", at: 5, venue: "kalshi", clv: 0.1 };
  check("proofEntries: no bad listing, no later side, no Kalshi price", M.proofEntries([a, b, c, bad, k]).length === 2 && !M.proofEntries([k]).length); }
check("twoWayMarkets: both sides over the bar at once, only then", M.twoWayMarkets([{ market: "ML", side: "home", mev: 0.03 }, { market: "ML", side: "away", mev: 0.03 }, { market: "TOT", side: "over", mev: 0.03 }]).has("ML")
  && M.twoWayMarkets([{ market: "ML", side: "home", mev: 0.03 }, { market: "ML", side: "away", mev: 0.01 }]).size === 0 && M.twoWayMarkets([{ market: "ML", side: "home", mev: 0.03 }, { market: "ML", side: "away", mev: 0.2 }]).size === 0);

// ---- the proof: n, mean >= 0 and a lower bound above zero ----
const clvs = (n, mean, amp) => Array.from({ length: n }, (_, i) => ({ clv: mean + (i % 2 ? amp : -amp) }));
{ const p = M.proofOf(clvs(60, 0.02, 0.05)), q = M.proofOf(clvs(60, 0.02, 0.2)), r = M.proofOf(clvs(49, 0.05, 0.01)), z = M.proofOf(clvs(60, -0.01, 0.01));
  check("proofOf: 60 bets, +2%, SD ~5%: lower bound above zero = proven", p.n === 60 && Math.abs(p.mean - 0.02) < 1e-9 && p.lo95 > 0 && p.proven, p);
  check("proofOf: the same mean with a wide spread is not proven (lower bound below zero)", q.mean > 0 && q.lo95 < 0 && !q.proven, q);
  check("proofOf: 49 bets are not enough, a negative mean is not proven", !r.proven && r.lo95 > 0 && !z.proven, [r, z]);
  check("proofOf: lo95 = mean - 1.645 sd / sqrt(n)", Math.abs(p.lo95 - (p.mean - 1.645 * p.sd / Math.sqrt(60))) < 1e-12);
  check("proofOf: nothing, one bet, and non-numbers are never proven", !M.proofOf([]).proven && M.proofOf([]).n === 0 && !M.proofOf([{ clv: 0.5 }]).proven && M.proofOf([{ clv: 0.5 }]).lo95 === null && M.proofOf([{ clv: null }, {}]).n === 0);
  M.applySettings({ clvMin: 20 });
  check("proofOf follows clvMin", M.proofOf(clvs(30, 0.02, 0.02)).proven === true && M.proofOf(clvs(15, 0.02, 0.02)).proven === false);
  M.applySettings({});
  check("provenOf: the stored summary (n, mean, se) gets the same verdict; no spread stored = not proven", M.provenOf({ n: 60, mean: 0.006, se: 0.002 }) && !M.provenOf({ n: 60, mean: 0.006, se: 0.004 }) && !M.provenOf({ n: 60, mean: 0.006 }) && !M.provenOf(undefined)); }
check("news stats use the same proof (60 graded alerts at a steady +3% CLV)", newsStats(Object.fromEntries(clvs(60, 0.03, 0.01).map((e, i) => [i, { ...e, res: "W", u: 1 }]))).proven === true && newsStats(Object.fromEntries(clvs(60, 0.01, 0.2).map((e, i) => [i, { ...e, res: "W", u: 1 }]))).proven === false);

// ---- price alerts never list both sides of a market ----
{ const cons = (hp, ap) => ({ fair: { ml: { home: 0.5, away: 0.5, n: 8 } }, best: { homeML: { price: hp, book: "dk" }, awayML: { price: ap, book: "fd" } }, sharp: [] });
  check("bookGaps: one side with a gap is alerted", bookGaps(cons(105, -120)).length === 1);
  check("bookGaps: both sides over the bar at once = neither (one price is stale)", bookGaps(cons(105, 105)).length === 0); }

// ---- new entries carry the price gap; the proof leaves Kalshi out; the Practice tab counts what the gate counts ----
{ const rec = { pick: null, practice: "ml-home", plays: [{ key: "ml-home", market: "ML", side: "home", line: null, odds: 110, ev: 0.31, mev: 0.0512, edge: 3, stake: 0.5 }] };
  const en = T.entryOf(rec);
  check("entryOf: the price gap is stored as mev beside the model's ev", en.mev === 0.051 && en.ev === 0.31 && M.gapOf(en) === 0.051, en);
  check("...a bad price gap is suspect even though ev alone looks normal", M.isSuspect({ ...en, mev: 0.12, ev: 0.04 }));
  const games = {};
  for (let i = 0; i < 70; i++) {
    const day = `2026-0${(i % 9) + 1}-01`;
    games[`NHL|${day}|A${i}@B${i}`] = { key: `NHL|${day}|A${i}@B${i}`, sport: "NHL", away: { abbr: `A${i}` }, home: { abbr: `B${i}` }, day, result: { as: 2, hs: 3 }, p: { h: 0.5, a: 0.5 }, proj: { total: 6, margin: 0.2, rawTotal: 6, rawMargin: 0.2 }, plays: [],
      entries: [{ v: 7, practice: true, key: "ml-home", market: "ML", side: "home", odds: 110, ev: 0.04, mev: 0.04, at: Date.parse("2026-01-01") + i, clv: 0.02 + (i % 2 ? 0.01 : -0.01), res: "W", u: 1.1, ...(i >= 60 ? { venue: "kalshi" } : {}) }] };   // 60 at the books, 10 at Kalshi, all months old
  }
  const L = E.learnFrom(games, "NHL"), c = L.clv7.ML;
  check("learned: Kalshi-priced entries never count toward the closing-line proof", c.n === 60 && c.proven === true && c.lo95 > 0 && c.sd > 0, c);
  const P = compilePractice(games, { now: Date.parse("2026-12-20"), learned: { sports: { NHL: L } } }), q = P.sports.find(s => s.sport === "NHL").proof.ML;
  check("Practice tab proof = the gate's proof: all time (entries from months ago), same n, mean and verdict, no Kalshi", q.n === c.n && Math.abs(q.clv - c.mean) < 1e-3 && q.proven === c.proven && q.need === 0, [q, c]);
  check("...and the picks list still keeps its 60-day window", P.picks.length === 0); }
console.log(`v7module: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
