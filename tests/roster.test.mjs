// Rosters (src/roster.js): every unit a team puts out, from ESPN's depth chart (NFL, NBA, NHL, MLB) or the last game's
// box score / squad (CFB, WNBA, college hoops, soccer), each player rated from his season, a rating per unit and the
// roster's power rating. Display only: the projection's lineup input never reads any of it.
import { readFileSync } from "fs";
import { parseDepth, buildRoster, unitRating, rosterPower, lineGrade, UNIT_WEIGHT } from "../src/roster.js";
import { parseLineups, playerRating } from "../src/routes.js";
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) pass++; else { fail++; console.log("  FAIL:", n, d === undefined ? "" : JSON.stringify(d).slice(0, 400)); } };
const fx = JSON.parse(readFileSync(new URL("./fixtures/depth_samples.json", import.meta.url)));
const sum = sp => JSON.parse(readFileSync(new URL(`./fixtures/summary_${sp}.json`, import.meta.url)));
const U = (R, k) => R.units.find(u => u.key === k);

// NFL: 11 on offense plus the rotation, 11+ on defense plus the rotation, and special teams
const nfl = buildRoster("NFL", { depth: parseDepth(fx.NFL) });
const off = U(nfl, "off"), def = U(nfl, "def"), st = U(nfl, "st");
check("NFL offense: 11 starters", off.players.filter(p => p.role === "starter").length === 11, off.players.map(p => p.pos));
check("NFL offense: QB, RB, three WRs, TE and all five linemen", ["QB", "RB", "TE", "LT", "LG", "C", "RG", "RT"].every(x => off.players.some(p => p.pos === x && p.role === "starter")) && off.players.filter(p => p.pos === "WR" && p.role === "starter").length === 3);
check("NFL offense: rotational RB, TE and WRs", off.players.filter(p => p.role === "rotation").length >= 3 && off.players.some(p => p.role === "rotation" && p.rpos === "RB") && off.players.some(p => p.role === "rotation" && p.rpos === "WR"), off.players.filter(p => p.role === "rotation"));
check("NFL defense: at least 11 starters plus a rotation", def.players.filter(p => p.role === "starter").length >= 11 && def.players.some(p => p.role === "rotation"), def.players.length);
check("NFL special teams: kicker, punter, snapper, returners", ["K", "P", "LS", "RET"].every(r => st.players.some(p => p.rpos === r)), st.players.map(p => p.rpos));
check("NFL: a starter listed Out is skipped for the next man up, with a note", def.players.some(p => /starting for Patrick Jones II \(Out\)/.test(p.note)) && !def.players.some(p => p.name === "Patrick Jones II"));
check("NFL: the out list names who is missing", nfl.out.some(o => o.name === "Bobby Okereke" && o.status === "Out"), nfl.out);
check("NFL: nobody twice in one unit", [off, def, st].every(u => new Set(u.players.map(p => p.id)).size === u.players.length));
check("NFL: rating positions for every slot", off.players.filter(p => /^(LT|LG|C|RG|RT)$/.test(p.pos)).every(p => p.rpos === "OL") && def.players.every(p => p.rpos === "DEF"));

// NBA: starting five and the bench
const nba = buildRoster("NBA", { depth: parseDepth(fx.NBA) });
check("NBA: starting five + bench", U(nba, "start").players.length === 5 && U(nba, "bench").players.length >= 3, nba.units.map(u => u.players.length));
check("NBA: an injured starter is replaced", U(nba, "start").players.some(p => /starting for Paul George/.test(p.note)), U(nba, "start").players);
check("NBA: nobody both starting and on the bench", !U(nba, "bench").players.some(p => U(nba, "start").players.some(q => q.id === p.id)));

// NHL: three lines, three pairs, two goalies (tonight's starter first), power play and penalty kill
const nhl = buildRoster("NHL", { depth: parseDepth(fx.NHL), starter: "Michael DiPietro" });
check("NHL: 9 forwards on three lines and 6 defensemen", U(nhl, "fwd").players.length === 9 && U(nhl, "dmen").players.length === 6 && U(nhl, "fwd").players[0].pos === "L1 LW", U(nhl, "fwd").players.map(p => p.pos));
check("NHL: tonight's goalie leads the goalies", U(nhl, "g").players[0].name === "Michael DiPietro" && /tonight's starter/.test(U(nhl, "g").players[0].note), U(nhl, "g").players);
check("NHL: special teams from the power play and penalty kill units", U(nhl, "st").players.some(p => /^PP/.test(p.pos)) && U(nhl, "st").players.some(p => /^PK/.test(p.pos)));

// MLB: the nine, the bench, the rotation and the bullpen
const mlb = buildRoster("MLB", { depth: parseDepth(fx.MLB) });
check("MLB: nine in the lineup", U(mlb, "lineup").players.filter(p => p.role === "starter").length === 9, U(mlb, "lineup").players.map(p => p.pos));
check("MLB: rotation of starting pitchers, skipping the injured", U(mlb, "rot").players.length >= 3 && U(mlb, "rot").players.every(p => p.rpos === "SP") && !U(mlb, "rot").players.some(p => p.name === "Max Fried"), U(mlb, "rot").players);
check("MLB: bullpen with the closer first", U(mlb, "pen").players[0].pos === "CL" && U(mlb, "pen").players.every(p => p.rpos === "RP"));

// box-score sports
const cj = sum("CFB"), cid = Object.keys(parseLineups(cj))[0], cfb = buildRoster("CFB", { summary: cj, teamId: cid });
check("CFB (no depth chart): offense, defense and special teams from the last box score", ["off", "def", "st"].every(k => U(cfb, k)?.players.length) && U(cfb, "off").players[0].rpos === "QB" && cfb.source === "box", cfb.units.map(u => u.key));
check("CFB: up to 11 defenders plus rotation; kicker and punter", U(cfb, "def").players.filter(p => p.role === "starter").length === 11 && U(cfb, "st").players.some(p => p.rpos === "K") && U(cfb, "st").players.some(p => p.rpos === "P"));
const sj = sum("Soccer"), sid = Object.keys(parseLineups(sj))[0], soc = buildRoster("Soccer", { players: parseLineups(sj)[sid].players });
check("soccer: the XI by line plus the bench", ["gk", "def", "mid", "att"].every(k => U(soc, k)) && ["gk", "def", "mid", "att"].reduce((a, k) => a + U(soc, k).players.length, 0) === 11 && U(soc, "bench").players.length > 0, soc.units.map(u => [u.key, u.players.length]));
const hj = sum("NHL"), hid = Object.keys(parseLineups(hj))[0], nhb = buildRoster("NHL", { players: parseLineups(hj)[hid].players });
check("hockey without a depth chart: forwards, defense, goalie from the box score", U(nhb, "fwd") && U(nhb, "dmen") && U(nhb, "g")?.players.length === 1);
check("nothing to build from -> null", buildRoster("NFL", {}) === null && buildRoster("CFB", { summary: {}, teamId: "1" }) === null);

// ratings
const u = { players: [{ rating: 80, role: "starter" }, { rating: 70, role: "starter" }, { rating: 60, role: "rotation" }, { rating: null, role: "starter" }] };
check("unit rating: starters full, rotation half, unrated left out", Math.abs(unitRating(u) - (80 + 70 + 30) / 2.5) < 1e-9, unitRating(u));
check("unit rating: a unit grade counts with its weight", Math.abs(unitRating({ players: [{ rating: 70, role: "starter" }], grade: { rating: 80, weight: 5 } }) - (70 + 400) / 6) < 1e-9);
const R = { units: [{ key: "off", players: [{ rating: 80, role: "starter" }] }, { key: "def", players: [{ rating: 70, role: "starter" }] }, { key: "st", players: [{ rating: 60, role: "starter" }] }] };
check("power: units weighed (football 45/45/10)", Math.abs(rosterPower("NFL", R) - (0.45 * 80 + 0.45 * 70 + 0.1 * 60)) < 1e-9 && R.units[0].rating === 80, R.power);
check("weights add to 1 for every sport", Object.values(UNIT_WEIGHT).every(w => Math.abs(Object.values(w).reduce((a, b) => a + b, 0) - 1) < 1e-9));
const lg = lineGrade([{ rank: 1, n: 32, txt: "3.0% sack rate allowed", rankTxt: "1st of 32" }, { rank: 32, n: 32, txt: "3.4 yards a carry", rankTxt: "32nd of 32" }]);
check("offensive line grade from the team's protection and run game ranks", lg.rating === 73 && lg.weight === 5 && /sack rate/.test(lg.why), lg);
const mk = o => ({ splits: { categories: [{ name: "x", stats: Object.entries(o).map(([name, value]) => ({ name, value })) }] } });
check("kicker rating", playerRating(mk({ gamesPlayed: 10, fieldGoalAttempts: 19, fieldGoalsMade: 17, fieldGoalPct: 89.5, longFieldGoalMade: 55, extraPointPct: 80.8 }), "NFL", "K")?.rating > 60);
check("punter rating", /net/.test(playerRating(mk({ gamesPlayed: 10, punts: 36, grossAvgPuntYards: 46.8, netAvgPuntYards: 41.5, puntsInside20: 18 }), "NFL", "P")?.why || ""));
check("returner rating", /kick return/.test(playerRating(mk({ gamesPlayed: 8, kickReturns: 27, yardsPerKickReturn: 25.8 }), "NFL", "RET")?.why || ""));
check("tight end rated like a receiver", playerRating(mk({ gamesPlayed: 10, receptions: 26, receivingYards: 245, receivingTouchdowns: 3 }), "NFL", "TE")?.rating > 0);
check("lineman: no individual rating (graded as a unit)", playerRating(mk({ gamesPlayed: 10 }), "NFL", "OL") === null);

// the projection's lineup input never reads the roster view
const app = readFileSync(new URL("../src/boardroom.jsx", import.meta.url), "utf8") + readFileSync(new URL("../src/tracker.js", import.meta.url), "utf8").replace(/^export /gm, "");   // the engine moved to src/tracker.js
const body = name => { const i = app.indexOf(name); const m = app.slice(i + 10).search(/\n(function |const |async function )/); return app.slice(i, i + 10 + m); };
check("applyLineups / rateLineups / lineupEdge / lineupFactor never touch the roster view", ["async function applyLineups", "async function rateLineups", "function lineupEdge", "function lineupFactor"].every(f => { const b = body(f); return b.length > 50 && !/loadRoster|buildRoster|rosterPower|rosterRate|_rosters/.test(b); }));

console.log(`roster: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
