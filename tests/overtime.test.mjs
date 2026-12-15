// Overtime and late-game football: a tied game can only end the way its sport's overtime ends (no 35-34 from 34-34
// in college football), basketball overtimes add about ten points a side, hockey still wins by one.
import { build } from "esbuild";
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { situationOf, drivePoints, liveExtras } from "../src/livetrack.js";
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) pass++; else { fail++; console.log("  FAIL:", n, d === undefined ? "" : JSON.stringify(d).slice(0, 400)); } };
const root = join(dirname(fileURLToPath(import.meta.url)), ".."), out = join(mkdtempSync(join(tmpdir(), "bbot-")), "engine.mjs");
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };
await build({ entryPoints: [join(root, "src/boardroom.jsx")], bundle: true, platform: "node", format: "esm", outfile: out, jsx: "automatic", loader: { ".jsx": "jsx" }, define: { "process.env.NODE_ENV": '"production"', __BUILD__: '"test"' }, logLevel: "error" });
const { engine: E } = await import(out);
const team = (name, abbr, gpg, gaa) => ({ name, abbr, record: "6-5", gpg, gaa, gp: 11, has: { gpg: true, gaa: true, gk: false, qb: false, rating: false, lineup: false }, prev: {}, hist: [], xg: {}, goalie: { name: "TBD" }, skaters: [] });
const md = (sport, a, h, live) => ({ away: a, home: h, league: { gpg: E.LEAGUE[sport].L }, matchInfo: {}, live });
const scoreOf = s => { const m = s.match(/(\d+)–(\d+)/); return [+m[1], +m[2]]; };

// Oklahoma State at Kansas, 34-34, in overtime
const OKST = team("Oklahoma State", "OKST", 31, 30), KU = team("Kansas", "KU", 30, 29);
const lv = E.liveState("CFB", { live: { period: 5, clock: 0, display: "OT", detail: "OT" }, home: { score: 34 }, away: { score: 34 } });
const sim = E.runSimulations(KU, OKST, "CFB", md("CFB", OKST, KU, lv), 10000, { power: false });
const top = sim.topSL.map(x => x.score);
check("CFB 34-34 in OT: 35-34 is not a likely score", !top.some(s => /35–34|34–35/.test(s)), top);
const margins = sim.topSL.map(x => { const [a, h] = scoreOf(x.score); return Math.abs(a - h); });
check("CFB 34-34 in OT: top scores are won by a field goal, a touchdown or a 2-point try", margins.every(m => [2, 3, 4, 6, 7].includes(m)), sim.topSL);
check("CFB 34-34 in OT: nobody finishes under 34", sim.avgHome >= 34 && sim.avgAway >= 34 && top.every(s => scoreOf(s).every(v => v >= 34)), top);
const px = E.priceGame(sim.plan, "CFB", 1);
const m1 = px.margin(0.5).gt - px.margin(1.5).gt + (px.margin(-1.5).gt - px.margin(-0.5).gt);
check("CFB OT pricing: a 1-point finish is rare (missed kick only)", m1 < 0.03, m1);
check("CFB OT pricing: total at least 68 + a field goal", px.total(70.5).gt > 0.95, px.total(70.5));
check("CFB OT pricing agrees with the sims on the winner", Math.abs(px.ml.pH * 100 - sim.homeWin) < 3, { exact: px.ml.pH, sim: sim.homeWin });

// late in the 4th, tied: what's left comes in football scores
const lv2 = E.liveState("CFB", { live: { period: 4, clock: 90, display: "1:30", detail: "1:30 - 4th" }, home: { score: 34 }, away: { score: 34 } });
const late = E.runSimulations(KU, OKST, "CFB", md("CFB", OKST, KU, lv2), 10000, { power: false });
const lateTop = late.topSL.slice(0, 5).map(x => x.score);
check("CFB 34-34 with 1:30 left: no 35-34 or 36-34 among the likely finishes", !lateTop.some(s => /3[56]–34|34–3[56]/.test(s) && !/OT/.test(s)), lateTop);
const pl = E.priceGame(late.plan, "CFB", 1);
check("CFB late pricing: no single-point margins outside overtime", pl.margin(0.5).gt - pl.margin(1.5).gt < 0.03, pl.margin(0.5));

// NBA overtime adds about ten points a side
const B = team("Away Hoops", "AWB", 114, 114), C = team("Home Hoops", "HMB", 114, 114);
const lvN = E.liveState("NBA", { live: { period: 5, clock: 300, display: "5:00", detail: "5:00 - OT" }, home: { score: 101 }, away: { score: 101 } });
const nba = E.runSimulations(C, B, "NBA", md("NBA", B, C, lvN), 8000, { power: false });
check("NBA tied in OT: each side adds about 10", nba.avgHome > 108 && nba.avgHome < 115 && nba.avgAway > 108, { h: nba.avgHome, a: nba.avgAway });
check("NBA tied in OT: 102-101 is not the likely finish", !nba.topSL.slice(0, 3).some(x => /101–102|102–101/.test(x.score)), nba.topSL.slice(0, 3));

// hockey: still one goal
const lvH = E.liveState("NHL", { live: { period: 4, clock: 300, display: "5:00", detail: "5:00 - OT" }, home: { score: 2 }, away: { score: 2 } });
const H1 = team("Away Pucks", "AWP", 3, 3), H2 = team("Home Pucks", "HMP", 3, 3);
const nhl = E.runSimulations(H2, H1, "NHL", md("NHL", H1, H2, lvH), 6000, { power: false });
check("NHL tied in OT: 3-2 either way", /2–3|3–2/.test(nhl.topSL[0].score), nhl.topSL.slice(0, 2));

// pre-game: expected totals stay near the teams' scoring (overtime points taken out of regulation)
const pre = E.runSimulations(C, B, "NBA", md("NBA", B, C, null), 20000, { power: false });
check("NBA pre-game: expected total still about 2 x 114", Math.abs(pre.avgHome + pre.avgAway - 228) < 6, pre.avgHome + pre.avgAway);
const ppre = E.priceGame(pre.plan, "NBA", 1);
check("NBA pre-game: exact and simulated totals agree", Math.abs(ppre.meanT - (pre.avgHome + pre.avgAway)) < 1.5, { exact: ppre.meanT, sim: pre.avgHome + pre.avgAway });
const cfbPre = E.runSimulations(KU, OKST, "CFB", md("CFB", OKST, KU, null), 20000, { power: false }), cp = E.priceGame(cfbPre.plan, "CFB", 1);
check("CFB pre-game: exact and simulated totals agree", Math.abs(cp.meanT - (cfbPre.avgHome + cfbPre.avgAway)) < 1.5, { exact: cp.meanT, sim: cfbPre.avgHome + cfbPre.avgAway });

// ---------- live edges: a game in progress priced from the score and clock ----------
const row = (sport, period, clock, hs, as, detail) => ({ state: "in", period, clock, display: "", detail, home: { score: String(hs) }, away: { score: String(as) } });
const nbaBase = { L: 114.5, muH: 116, muA: 112, otP: 0.55 };
const up20 = E.livePrice(nbaBase, row("NBA", 4, 120, 110, 90, "2:00 - 4th"), "NBA");
check("live: up 20 with 2:00 left is nearly a lock", up20.bets[0].wc > 0.98 && up20.bets[0].live && up20.bets[0].minEdge === E.LIVE_EDGE, up20.bets);
const tied = E.livePrice(nbaBase, row("NBA", 2, 720, 50, 50, "Halftime"), "NBA");
check("live: tied at the half leans to the better team, not far from 50/50", tied.bets[0].wc > 0.5 && tied.bets[0].wc < 0.65, tied.bets[0].wc);
const ot = E.livePrice({ L: 29, muH: 30, muA: 30, otP: 0.5 }, row("CFB", 5, 0, 34, 34, "OT"), "CFB");
check("live: CFB 34-34 in OT is a coin flip and the total is past 70", Math.abs(ot.bets[0].wc - 0.5) < 0.03 && ot.px.total(70.5).gt > 0.99, { p: ot.bets[0].wc, t: ot.px.total(70.5) });
check("live: a game not in progress isn't priced", E.livePrice(nbaBase, { ...row("NBA", 1, 720, 0, 0, ""), state: "pre" }, "NBA") === null);
const soc = E.livePrice({ L: 1.4, muH: 1.5, muA: 1.2, otP: 0.5 }, { state: "in", period: 2, clock: 4800, display: "80'", detail: "80'", home: { score: "1" }, away: { score: "0" } }, "Soccer");
check("live soccer: three-way chances, home up 1-0 at 80'", soc.bets.length === 3 && soc.bets[0].wc > 0.75 && Math.abs(soc.bets.reduce((t, b) => t + b.wc, 0) - 1) < 1e-6, soc.bets.map(b => b.wc));
// ---------- live game state: the ball, foul trouble, Kalshi's live lines ----------
check("drive points: closer to the goal is worth more, 4th down less", drivePoints(5) > drivePoints(40) && drivePoints(40) > drivePoints(80) && drivePoints(30, 4, 10) < drivePoints(30, 1, 10));
const fbRow = { state: "in", period: 4, clock: 300, display: "5:00", detail: "5:00 - 4th", homeId: "2", awayId: "1", away: { abbr: "OKST", score: "27" }, home: { abbr: "KU", score: "27" },
  sit: { possession: "1", possessionText: "KU 12", down: 1, distance: 10, isRedZone: true, downDistanceText: "1st & 10 at KU 12", homeTimeouts: 2, awayTimeouts: 1 } };
const st = situationOf(fbRow, "CFB");
check("situation: OKST ball 12 yards from the goal, 1st & 10", st.poss === "away" && st.ytg === 12 && st.down === 1 && st.redZone, st);
const cfbBase = { L: 29, muH: 30, muA: 30, otP: 0.5 };
const noBall = E.livePrice(cfbBase, { ...fbRow, sit: undefined }, "CFB"), ball = E.livePrice(cfbBase, fbRow, "CFB");
check("live: OKST in the red zone tied with 5:00 left is the favourite", ball.bets[1].wc > noBall.bets[1].wc + 0.08 && ball.info.adj.some(a => /OKST ball/.test(a)), { with: ball.bets[1].wc, without: noBall.bets[1].wc, adj: ball.info.adj });
// Dec 14: live lines come from the books' live prices (never Kalshi's ladder): OKST -3.5 and 64.5 at the books
const at = new Date().toISOString(), lb = (sp, tot, ml) => ({ ml: { away: ml[0], home: ml[1] }, sp: { away: [sp, -110], home: [-sp, -110] }, tot: { line: tot, over: -110, under: -110 }, at, u: at });
const { consensus } = await import("../src/odds.js");
const liveC = consensus({ fanduel: lb(-3.5, 64.5, [-160, 135]), betrivers: lb(-3.5, 64.5, [-155, 130]), bet365: lb(-3.5, 64.5, [-165, 140]) });
const lines = E.livePrice(cfbBase, fbRow, "CFB", { books: liveC });
const spA = lines.bets.find(b => b.key === "sp-away"), tot = lines.bets.find(b => b.key === "tot-over");
check("live lines: the spread is OKST -3.5 (the books' live line)", lines.mkt.awaySpread === -3.5 && spA.line === -3.5 && spA.minEdge === E.LIVE_EDGE, lines.mkt);
check("live lines: the total is 64.5", lines.mkt.total === 64.5 && tot.line === 64.5 && tot.wc > 0 && tot.wc < 1, lines.mkt);
check("live lines: each bet carries the books' live fair chance and best live price", spA.bookFair > 0.45 && spA.bookFair < 0.55 && spA.bookOdds === -110 && lines.bets.find(b => b.key === "ml-away").bookOdds === -155, spA);
check("live lines: a Kalshi snapshot alone prices no spread or total (books only)", !E.livePrice(cfbBase, fbRow, "CFB", { snap: { spr: { home: [[3.5, 0.4, 0.42]], away: [] }, tot: [[64.5, 0.47, 0.49]] } }).bets.some(b => b.market !== "ML"));
check("live lines: cover chances on both sides add to 1", Math.abs(spA.wc + lines.bets.find(b => b.key === "sp-home").wc - 1) < 1e-9);
const nbaRow = { state: "in", period: 4, clock: 240, display: "4:00", detail: "4:00 - 4th", homeId: "8", awayId: "20", away: { abbr: "PHI", score: "100" }, home: { abbr: "DET", score: "100" } };
const box = { fouls: { a: 20, h: 15 }, trouble: { away: ["Embiid (5)", "Maxey (5)"], home: [] }, injuries: [{ side: "home", text: "Cunningham injured on the play" }], run: { a: 2, h: 10, since: "Q4 7:00" } };
const nb0 = E.livePrice(nbaBase, nbaRow, "NBA"), nb1 = E.livePrice(nbaBase, nbaRow, "NBA", { box });
check("live: two PHI starters in foul trouble tilt it to DET", nb1.bets[0].wc > nb0.bets[0].wc && nb1.info.adj.some(a => /foul trouble/.test(a)), { with: nb1.bets[0].wc, without: nb0.bets[0].wc });
check("live: the run and injury report are shown, not priced", nb1.info.run.h === 10 && nb1.info.injuries.length === 1 && !nb1.info.adj.some(a => /run|injur/i.test(a)));
const feed = { F: { home: { id: "8" }, away: { id: "20" }, teamStats: [{ label: "Fouls", a: "20", h: "15" }] }, plays: [{ text: "Cunningham injured on the play", side: "home", as: 100, hs: 100, period: "Q4", clock: "4:00" }, { text: "jumper", as: 100, hs: 98, period: "Q4", clock: "5:00" }, { text: "layup", as: 98, hs: 90, period: "Q4", clock: "7:00" }] };
const j = { boxscore: { players: [{ team: { id: "20" }, statistics: [{ labels: ["MIN", "PF"], athletes: [{ athlete: { shortName: "J. Embiid" }, starter: true, stats: ["30", "5"] }, { athlete: { shortName: "T. Maxey" }, starter: true, stats: ["32", "3"] }] }] }] } };
const ex = liveExtras(j, feed, "NBA");
check("box score: fouls, foul trouble, injury report and the run", ex.fouls.a === 20 && ex.trouble.away.length === 1 && /Embiid/.test(ex.trouble.away[0]) && ex.injuries.length === 1 && ex.run.h === 10 && ex.run.a === 2, ex);
console.log(`overtime: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
