// Ledger: money invariants (fees on pushes, week start across DST) and bad-price rejection.
import { settleSlip, bettorStats, boardFun, weekStartET, gradeLeg, readOdds, slipPrice } from "../src/bets.js";
import { parseEvent, parseAN } from "../src/odds.js";
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) pass++; else { fail++; console.log("  FAIL:", n, d === undefined ? "" : JSON.stringify(d).slice(0, 400)); } };

// ---- #8 a pushed ticket's fee is still lost ----
const L = (res, odds) => ({ res, odds, sport: "NBA" });
check("push with a fee loses the fee", settleSlip({ stake: 10, outside: { fee: 1.5 }, legs: [L("P")] }).profit === -1.5);
check("push without a fee is 0", settleSlip({ stake: 10, legs: [L("P")] }).profit === 0);
// hand-worked: +9.09, -20, +14.09 (5 x (1.90909 x 2 - 1)), -11 (stake + fee), -1.5, +19 (10 x 2 - 1), 0, -8  => 1.68
const raw = [
  { id: "a", stake: 10, legs: [L("W", -110)] },
  { id: "b", stake: 20, legs: [L("L", -110)] },
  { id: "c", stake: 5, legs: [L("W", -110), L("W", 100)] },
  { id: "d", stake: 10, outside: { fee: 1 }, legs: [L("L", 200)] },
  { id: "e", stake: 10, outside: { fee: 1.5 }, legs: [L("P")] },
  { id: "f", stake: 10, outside: { fee: 1, dec: 3 }, legs: [L("W", 150), L("W", 150)] },
  { id: "g", stake: 10, legs: [L("P")] },
  { id: "h", stake: 8, legs: [L("L", 100), L("W", 100)] },
];
const want = { a: 9.09, b: -20, c: 14.09, d: -11, e: -1.5, f: 19, g: 0, h: -8 };
const slips = raw.map((x, i) => { const r = settleSlip(x); return { ...x, status: r.status, profit: r.profit, settled: `2026-11-1${i}T12:00:00Z` }; });
check("each slip settles to the hand-worked profit", slips.every(x => x.profit === want[x.id]), slips.map(x => [x.id, x.profit]));
const pend = { id: "p", status: "pending", stake: 99, legs: [L(null, 100)] };
const st = bettorStats([...slips, pend]);
check("ledger: net equals the sum of settled profits (1.68)", st.net === 1.68, st);
check("ledger: W3 L3 P2, staked 66.5 (stakes 63 plus fees 1 + 1.5 + 1; a push stakes only its fee)", st.W === 3 && st.L === 3 && st.P === 2 && Math.abs(st.staked - 66.5) < 1e-9, st);
check("a lost $10 ticket with a $1 fee is -100% ROI, not worse", Math.abs(bettorStats([{ id: "q", stake: 10, outside: { fee: 1 }, legs: [L("L", 200)], status: "lost", profit: -11 }]).roi + 1) < 1e-9);
check("ledger: lost = 20 + 11 + 1.5 + 8", st.lost === 40.5, st.lost);
check("by sport net matches", Math.round(st.bySport.NBA.net * 100) / 100 === 1.68, st.bySport);
const now = Date.parse("2026-11-14T20:00:00Z");
const f = boardFun([{ username: "z", slips }], now);
check("boardFun counts the pushed fee (series ends at 1.68)", f.players.z.series.at(-1) === 1.68, f.players.z.series);

// ---- #10 weekStartET across DST ----
check("Sun Nov 1 11:30 PM ET (fall back) -> Mon Oct 26", weekStartET(Date.parse("2026-11-02T04:30:00Z")) === "2026-10-26");
check("Mon Nov 2 12:30 AM ET -> Mon Nov 2", weekStartET(Date.parse("2026-11-02T05:30:00Z")) === "2026-11-02");
check("Sun Mar 8 (spring forward) -> Mon Mar 2", weekStartET(Date.parse("2026-03-08T12:00:00Z")) === "2026-03-02");
check("Mon Mar 9 -> Mon Mar 9", weekStartET(Date.parse("2026-03-09T12:00:00Z")) === "2026-03-09");
check("ordinary Wednesday", weekStartET(Date.parse("2026-11-18T17:00:00Z")) === "2026-11-16");

// ---- #12 bad prices ----
for (const bad of ["0", "50", "-99", "+99"]) check(`readOdds rejects ${bad}`, readOdds(bad) == null, readOdds(bad));
check("readOdds keeps -100 and +100", readOdds("-100") === -100 && readOdds("+100") === 100);
check("slipPrice rejects a price under 100", slipPrice([-110, 50], 10) === null && slipPrice([0], 10) === null);
check("a bad leg price is treated as no price (profit 0, finite), never Infinity", (r => r.status === "won" && r.profit === 0 && r.dec === 1)(settleSlip({ stake: 10, legs: [{ res: "W", odds: 0 }, { res: "W", odds: -110 }] })));
const done = { state: "post", away: { score: "100" }, home: { score: "90" } };
check("total with no line stays pending", gradeLeg({ sport: "NBA", market: "total", side: "over", line: null }, done) === null);
check("total with a missing line stays pending", gradeLeg({ sport: "NBA", market: "total", side: "under" }, done) === null);
check("spread with no line stays pending", gradeLeg({ sport: "NBA", market: "spread", side: "home", line: null }, done) === null);
check("total with a line still grades", gradeLeg({ sport: "NBA", market: "total", side: "over", line: 180.5 }, done) === "W");
const ev = (hp, ap) => ({ id: "x", home_team: "H", away_team: "A", bookmakers: [{ key: "k", markets: [{ key: "h2h", outcomes: [{ name: "H", price: hp }, { name: "A", price: ap }] }] }] });
check("parseEvent drops a book with a price of 0", Object.keys(parseEvent(ev(0, -110)).books).length === 0);
check("parseEvent drops a book with |price| < 100", Object.keys(parseEvent(ev(-110, 50)).books).length === 0);
check("parseEvent keeps a valid book", parseEvent(ev(-110, 100)).books.k.ml.home === -110);
const an = o => parseAN({ id: 1, status: "scheduled", start_time: "t", home_team_id: 1, away_team_id: 2, teams: [{ id: 1, full_name: "H" }, { id: 2, full_name: "A" }], markets: { 68: { event: { moneyline: [{ side: "home", odds: o, line_status: "normal" }, { side: "away", odds: -110, line_status: "normal" }] } } } });
check("parseAN drops a price of 0", an(0)?.books?.draftkings === undefined);
check("parseAN keeps a valid price", an(-120)?.books?.draftkings?.ml?.home === -120, an(-120));
console.log(`ledger: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
