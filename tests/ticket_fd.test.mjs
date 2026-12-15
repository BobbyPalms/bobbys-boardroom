// Dec 14: a real FanDuel same-game parlay screenshot (Steelers @ Jaguars, MNF), as the text reader saw it three ways
// (the site's own preprocessing, and two page layouts). Each must read the same ticket.
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { parseTicket, gradeProp, propLabel } from "../src/ticket.js";
import { settleSlip } from "../src/bets.js";
import { legProgress } from "../src/legtrack.js";
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) pass++; else { fail++; console.log("  FAIL:", n, d === undefined ? "" : JSON.stringify(d).slice(0, 500)); } };
const dir = join(dirname(fileURLToPath(import.meta.url)), "fixtures/tickets"), G = "Pittsburgh Steelers @ Jacksonville Jaguars";
for (const f of ["fd_sgp_site.txt", "fd_sgp_psm3.txt", "fd_sgp_psm6.txt"]) {
  const t = parseTicket(readFileSync(join(dir, f), "utf8"), { sport: "NFL" }), L = t.legs;
  check(`${f}: FanDuel (no "FanDuel" on it; "DK Metcalf" is not DraftKings)`, t.book === "FanDuel", t.book);
  check(`${f}: bet $50, payout $661.13`, t.stake === 50 && t.payout === 661.13, [t.stake, t.payout]);
  check(`${f}: the boosted price +1222, from the payout (not the struck-through +815)`, t.odds === 1222 && Math.abs(t.dec - 13.2226) < 1e-4, t.odds);
  check(`${f}: same-game parlay, Bet Protect, $1.50 fee ($51.50 charged)`, t.sgp && t.protect && t.fee === 1.5 && t.charged === 51.5, [t.sgp, t.protect, t.fee]);
  check(`${f}: four legs, the collapsed summary line not counted again`, L.length === 4, L.map(l => l.text));
  check(`${f}: every leg is in the one game`, L.every(l => l.matchup === G), L.map(l => l.matchup));
  check(`${f}: Steelers moneyline`, L[0].kind === "team" && L[0].text === "Pittsburgh Steelers ML", L[0]);
  check(`${f}: the game total over 37.5`, L[1].kind === "team" && /Pittsburgh Steelers \/ Jacksonville Jaguars Over 37\.5/.test(L[1].text), L[1].text);
  check(`${f}: DK Metcalf 40+ receiving yards (over 39.5)`, L[2].kind === "prop" && L[2].prop.player === "DK Metcalf" && L[2].prop.stat === "rec_yds" && L[2].prop.side === "over" && L[2].prop.line === 39.5, L[2].prop);
  check(`${f}: DK Metcalf or Jaylen Warren anytime TD`, L[3].kind === "prop" && L[3].prop.player === "DK Metcalf or Jaylen Warren" && L[3].prop.stat === "anytime_td" && L[3].prop.side === "yes" && L[3].prop.line == null, L[3].prop);
}
// grading the either-player TD from a box score
const box = (rows) => ({ away: [{ name: "Pittsburgh Receiving", labels: ["REC", "YDS", "TD"], rows: rows.rec }, { name: "Pittsburgh Rushing", labels: ["CAR", "YDS", "TD"], rows: rows.rush }], home: [] });
const leg = { sport: "NFL", prop: { player: "DK Metcalf or Jaylen Warren", stat: "anytime_td", side: "yes", line: null } };
check("either player: Warren's rushing TD wins it", gradeProp(leg, box({ rec: [{ name: "DK Metcalf", stats: ["5", "62", "0"] }, { name: "Jaylen Warren", stats: ["2", "11", "0"] }], rush: [{ name: "Jaylen Warren", stats: ["12", "48", "1"] }] })) === "W");
check("either player: both played, neither scored = L", gradeProp(leg, box({ rec: [{ name: "DK Metcalf", stats: ["5", "62", "0"] }, { name: "Jaylen Warren", stats: ["2", "11", "0"] }], rush: [{ name: "Jaylen Warren", stats: ["12", "48", "0"] }] })) === "L");
check("either player: one missing and the other didn't score = settle by hand", gradeProp(leg, box({ rec: [{ name: "DK Metcalf", stats: ["5", "62", "0"] }], rush: [] })) === null);
check("either player: the label reads naturally", /DK Metcalf or Jaylen Warren/.test(propLabel(leg.prop)), propLabel(leg.prop));
// the $1.50 fee is part of what's at stake
const sl = { stake: 50, outside: { dec: 13.2226, fee: 1.5 }, legs: [{ res: "W" }, { res: "W" }, { res: "W" }, { res: "W" }] };
check("won: $661.13 back on $51.50 charged = +$609.63", settleSlip(sl).profit === 609.63, settleSlip(sl));
check("lost: the whole $51.50", settleSlip({ ...sl, legs: [{ res: "L" }, { res: "W" }, { res: "W" }, { res: "W" }] }).profit === -51.5);
check("no fee: unchanged", settleSlip({ stake: 50, outside: { dec: 13.2226 }, legs: [{ res: "W" }] }).profit === 611.13);
// live tracking: Metcalf with no catch yet isn't in the receiving box: 0 of 39.5 so far, not a missing line
const mLeg = { market: "prop", sport: "NFL", prop: { player: "DK Metcalf", stat: "rec_yds", side: "over", line: 39.5 } };
const early = { players: box({ rec: [{ name: "Jaylen Warren", stats: ["1", "6", "0"] }], rush: [] }) };
const lp = legProgress(mLeg, { state: "in" }, early);
check("live: no catch yet = 0 / 39.5 (the line shows from kickoff)", lp && lp.kind === "count" && lp.value === 0 && lp.target === 39.5 && lp.done === false, lp);
check("live: once he's in the box, his yards count", legProgress(mLeg, { state: "in" }, { players: box({ rec: [{ name: "DK Metcalf", stats: ["2", "27", "0"] }], rush: [] }) })?.value === 27);
check("after the final, missing stays missing (graded as didn't play)", legProgress(mLeg, { state: "post" }, early) === null);
check("live: the either-player TD with neither in the box yet = 0 / 1", legProgress({ market: "prop", sport: "NFL", prop: leg.prop }, { state: "in" }, { players: box({ rec: [], rush: [] }) })?.value === 0);
console.log(`ticket_fd: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
