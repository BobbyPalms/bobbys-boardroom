// Engine v5 pick rules: power no-vig prices, the pick bar (EV, longshot floor, benched markets), and the two sports
// that keep engine v4 exactly as it was (women's college hoops, NHL).
import { build } from "esbuild";
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { devigPower } from "../src/power.js";
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) pass++; else { fail++; console.log("  FAIL:", n, d === undefined ? "" : JSON.stringify(d).slice(0, 300)); } };
const root = join(dirname(fileURLToPath(import.meta.url)), ".."), out = join(mkdtempSync(join(tmpdir(), "bbv5-")), "engine.mjs");
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };
await build({ entryPoints: [join(root, "src/boardroom.jsx")], bundle: true, platform: "node", format: "esm", outfile: out, jsx: "automatic", loader: { ".jsx": "jsx" }, define: { "process.env.NODE_ENV": '"production"', __BUILD__: '"test"' }, logLevel: "error" });
const { engine: E } = await import(out);
const dec = o => (o > 0 ? 1 + o / 100 : 1 + 100 / -o);
const prop = os => { const q = os.map(o => 1 / dec(o)), s = q.reduce((a, b) => a + b, 0); return q.map(v => v / s); };

// devigPower
const p1 = devigPower([1 / dec(-110), 1 / dec(-110)]);
check("power: even prices stay 50/50", Math.abs(p1[0] - 0.5) < 1e-9 && Math.abs(p1[0] + p1[1] - 1) < 1e-9, p1);
const p2 = devigPower([1 / dec(-600), 1 / dec(450)]), q2 = prop([-600, 450]);
check("power: sums to 1", Math.abs(p2[0] + p2[1] - 1) < 1e-9, p2);
check("power: the longshot gets less than proportional", p2[1] < q2[1] && p2[0] > q2[0], { p2, q2 });
const p3 = devigPower([1 / dec(150), 1 / dec(240), 1 / dec(190)]);
check("power: 3-way sums to 1 and keeps the order", Math.abs(p3.reduce((a, b) => a + b, 0) - 1) < 1e-9 && p3[0] > p3[2] && p3[2] > p3[1], p3);

// fairPrices: v4 sports stay proportional, others go power
check("CBBW and NHL keep engine v4", E.V4_KEEP.has("CBBW") && E.V4_KEEP.has("NHL") && E.V4_KEEP.size === 2);
for (const sp of ["CBBW", "NHL"]) { const a = E.fairPrices(sp, [-600, 450]); check(`${sp}: proportional no-vig as before`, Math.abs(a[1] - q2[1]) < 1e-12, a); }
for (const sp of ["NBA", "CBB", "Soccer", "CFB", "NFL", "MLB"]) { const a = E.fairPrices(sp, [-600, 450]); check(`${sp}: power no-vig`, Math.abs(a[1] - p2[1]) < 1e-12, a); }

// candidates: fair prices per sport
const rec = { mkt: { homeML: -600, awayML: 450, awaySpread: 9.5, homeSpreadOdds: -110, awaySpreadOdds: -110, total: 140.5, overOdds: -105, underOdds: -115 }, md: { away: { abbr: "AWY" }, home: { abbr: "HOM" } } };
const px = { ml: { pH: 0.8, pD: 0, pA: 0.2 }, margin: () => ({ gt: 0.5, lt: 0.5, push: 0 }), total: () => ({ gt: 0.5, lt: 0.5, push: 0 }) };
const fairOf = (sp, key) => E.candidates({ ...rec }, px, sp, true).find(b => b.key === key).fair;
check("candidates CBBW: moneyline fair unchanged (proportional)", Math.abs(fairOf("CBBW", "ml-away") - q2[1]) < 1e-12);
check("candidates NHL: total fair unchanged (proportional)", Math.abs(fairOf("NHL", "tot-over") - prop([-105, -115])[0]) < 1e-12);
check("candidates NBA: moneyline fair is the power price", Math.abs(fairOf("NBA", "ml-away") - p2[1]) < 1e-12);

// pickBar
const bet = (o) => ({ market: "ML", fair: 0.30, ev: 0.05, ...o });
check("bar: CBBW never gated", E.pickBar(bet({ fair: 0.1, ev: 0.001 }), "CBBW") === null && E.pickBar(bet({ fair: 0.1, ev: 0.001 }), "NHL") === null);
check("bar: NBA longshot under 30% is gated", /Longshot/.test(E.pickBar(bet({ fair: 0.22 }), "NBA") || ""));
check("bar: NBA EV under 2% is gated", /EV/.test(E.pickBar(bet({ ev: 0.015 }), "NBA") || ""));
check("bar: NBA 30% side at 5% EV passes", E.pickBar(bet({}), "NBA") === null);
check("bar: a spread is not held to the moneyline floor", E.pickBar({ market: "SPR", fair: 0.2, ev: 0.03 }, "CBB") === null);

// learnFrom bench: the sim's side of totals loses 60% of 150 lines
const games = {};
for (let i = 0; i < 150; i++) {
  for (const sp of ["NBA", "CBBW"]) {
    const lose = i % 5 < 3, k = `${sp}|${i}`;
    games[k] = { key: k, sport: sp, day: "2026-11-10", neutral: false, away: { abbr: "A" + (i % 9) }, home: { abbr: "H" + (i % 7) }, p: { h: 0.5, a: 0.5 },
      proj: { total: 220, margin: 1, rawTotal: 220, rawMargin: 1 }, result: { hs: 112, as: 108 },
      plays: [{ key: "tot-over", market: "TOT", side: "over", fair: 0.5, wc: 0.56, res: lose ? "L" : "W" }, { key: "tot-under", market: "TOT", side: "under", fair: 0.5, wc: 0.44, res: lose ? "W" : "L" }] };
  }
}
const lnba = E.learnFrom(games, "NBA"), lw = E.learnFrom(games, "CBBW");
check("learn: NBA totals benched at 60-90", lnba.bench && lnba.bench.includes("TOT") && lnba.lines.TOT[0] === 60 && lnba.lines.TOT[1] === 90, lnba.lines);
check("learn: NBA spreads not benched without lines", !lnba.bench.includes("SPR"));
check("learn: CBBW gets no bench at all (v4 kept)", lw.bench === undefined && lw.lines === undefined, Object.keys(lw));
// a coin-flip record is not benched
for (const g of Object.values(games)) if (g.sport === "NBA") { const w = Number(g.key.split("|")[1]) % 2 === 0; g.plays[0].res = w ? "W" : "L"; g.plays[1].res = w ? "L" : "W"; }
check("learn: a 75-75 record is not benched", !E.learnFrom(games, "NBA").bench.includes("TOT"));

console.log(`v5: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
