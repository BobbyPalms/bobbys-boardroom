// Matchups and mismatches (src/matchups.js): ESPN season stats -> per-team metrics, ranked across the league, then one
// side's offense lined up against the other's defense unit by unit, each team's identity, and style against scheme.
// Display only: nothing here may touch the engine. Fixtures are real ESPN answers (tests/fixtures/matchups_samples.json).
import { readFileSync } from "fs";
import { extract, rankLeague, buildLeague, matchupReport, statsUrl, METRICS, UNITS, MU_FAMILY, withHistory, allowedFromGames } from "../src/matchups.js";
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) pass++; else { fail++; console.log("  FAIL:", n, d === undefined ? "" : JSON.stringify(d).slice(0, 400)); } };
const near = (a, b, t = 0.01) => Math.abs(a - b) <= t;
const fx = JSON.parse(readFileSync(new URL("./fixtures/matchups_samples.json", import.meta.url)));

// 1 · extraction from real ESPN answers
const okst = extract("CFB", fx.CFB["197"]).m, ku = extract("CFB", fx.CFB["2305"]).m;
check("football: points a game", okst.ppg === 41.75, okst.ppg);
check("football: yards a play = total yards / plays", near(okst.ypp, 6232 / 889), okst.ypp);
check("football: run rate counts sacks as pass plays", near(ku.runRate, 543 * 100 / (543 + 346 + 18)), ku.runRate);
check("football: sack rate allowed", near(okst.sackRate, 14 * 100 / (452 + 14)), okst.sackRate);
check("football: defense reads what opponents did (points allowed)", okst.ppgA === 30.917 && ku.ppgA === 26.417, [okst.ppgA, ku.ppgA]);
check("football: pass rush = sacks made per opponent dropback", near(okst.pressure, 25 * 100 / (345 + 25)), okst.pressure);
check("football: takeaways a game", near(ku.take, 22 / 12), ku.take);
check("football: minutes of possession", near(okst.top, 20757 / 12 / 60), okst.top);
const bos = extract("NBA", fx.NBA["2"]).m;
check("basketball: pace, eFG, turnover ratio", bos.pace === 96.044 && bos.efg === 53.144 && bos.tov === 13.161, bos);
check("basketball: 3-point rate = 3PA / FGA", near(bos.threeRate, 44.75 * 100 / 89.05), bos.threeRate);
check("basketball: paint points a game", near(bos.paint, 782 / 20), bos.paint);
const nhl = extract("NHL", fx.NHL["1"]).m;
check("hockey: PP%, PK%, save % as a percent", nhl.pp === 21.429 && nhl.pk === 81.111 && near(nhl.sv, 90.4), nhl);
check("hockey: power plays a game", near(nhl.ppOpp, 84 / 26), nhl.ppOpp);
const ars = extract("Soccer", fx.Soccer["359"]).m;
check("soccer: xG for and against, possession", ars.xg === 1.613 && ars.xga === 0.843 && ars.poss === 59.992, ars);
check("soccer: save % from saves and goals conceded", near(ars.savePct, 25 * 100 / 34), ars.savePct);
check("soccer: clean-sheet rate", near(ars.cs, 7 * 100 / 12), ars.cs);
const nyy = extract("MLB", fx.MLB["1"]).m;
check("baseball: OPS, ERA, runs allowed a game", near(nyy.ops, 0.7103) && near(nyy.era, 4.0666) && near(nyy.rapg, 739 / 161), nyy);
check("baseball: walks per 9 from walks and innings", near(nyy.bb9, 535 * 9 / 1436.1), nyy.bb9);
check("every extracted metric is defined in METRICS", ["CFB", "NBA", "NHL", "Soccer", "MLB"].every(sp => Object.values(fx[sp]).every(j => Object.keys(extract(sp, j).m).every(k => METRICS[MU_FAMILY[sp]][k]))));
check("every unit uses defined metrics", Object.entries(UNITS).every(([f, us]) => us.every(u => u.slice(1).filter(Boolean).every(k => k.split("|").every(x => METRICS[f][x])))));
check("basketball points allowed come from the standings row", withHistory("NBA", { m: { ppg: 110 } }, [2026, 20, 110.6, 104.2, 112, "nba", "BOS"]).m.ppgA === 104.2);

// 1b · what opponents did against them, from box scores (basketball and soccer have no "allowed" stats page)
const bg = (aid, hid, as, hs, a, h) => ({ away: { id: aid, score: as }, home: { id: hid, score: hs }, stats: [["FG", a.fg, h.fg], ["3PT", a.tp, h.tp], ["FT", a.ft, h.ft], ["Offensive Rebounds", a.orb, h.orb], ["Defensive Rebounds", a.drb, h.drb], ["Total Turnovers", a.to, h.to], ["Points in Paint", a.pip, h.pip], ["Fast Break Points", a.fb, h.fb]] });
const L1 = { fg: "40-90", tp: "12-36", ft: "18-24", orb: "10", drb: "30", to: "14", pip: "44", fb: "12" }, L2 = { fg: "36-88", tp: "10-40", ft: "12-15", orb: "12", drb: "34", to: "10", pip: "36", fb: "8" };
const AL = allowedFromGames("NBA", [bg("1", "2", 110, 94, L1, L2), bg("2", "1", 94, 110, L2, L1), bg("1", "2", 110, 94, L1, L2)]);
const poss2 = 88 - 12 + 10 + 0.44 * 15;
check("box scores: points allowed per 100 opponent possessions", near(AL["1"].m.drtg, 94 * 100 / poss2), AL["1"].m);
check("box scores: opponent eFG% and 3-point % allowed", near(AL["1"].m.efgA, (36 + 5) * 100 / 88) && near(AL["1"].m.threePctA, 25), AL["1"].m);
check("box scores: turnovers forced per 100, offensive rebound rate allowed", near(AL["1"].m.tovForced, 10 * 100 / poss2) && near(AL["1"].m.orbA, 12 * 100 / 42), AL["1"].m);
check("box scores: paint and fast-break points allowed a game", AL["2"].m.paintA === 44 && AL["2"].m.fastA === 12 && AL["2"].n === 3);
check("box scores: fewer than 3 games on file -> left out", Object.keys(allowedFromGames("NBA", [bg("1", "2", 110, 94, L1, L2)])).length === 0);
const SA = allowedFromGames("Soccer", Array.from({ length: 3 }, () => ({ away: { id: "9", score: 1 }, home: { id: "8", score: 0 }, stats: [["Possession", "60", "40"], ["ON GOAL", "5", "2"], ["Accurate Passes", "400", "200"], ["Passes", "480", "300"], ["Corner Kicks", "6", "3"]] })));
check("soccer box scores: pass accuracy and shots on target allowed", near(SA["9"].m.passA, 200 * 100 / 300) && SA["9"].m.sotA === 2 && SA["8"].m.sotA === 5 && SA["9"].m.possA === 40, SA);
check("football and hockey already have allowed stats: nothing added", Object.keys(allowedFromGames("NFL", [])).length === 0 && Object.keys(allowedFromGames("NHL", [{ away: { id: 1 }, home: { id: 2 }, stats: [["Shots", "1", "2"]] }])).length === 0);
const BL = buildLeague("NBA", [{ id: "2", j: fx.NBA["2"] }, { id: "8", j: fx.NBA["8"] }], { "2": { n: 9, m: { drtg: 108, tovForced: 15 } }, "8": { n: 8, m: { drtg: 112, tovForced: 13 } } });
const RB = matchupReport("NBA", BL, "8", "2");
check("basketball units use the allowed numbers when they are on file", RB.units.some(u => u.label === "Ball security vs pressure" && u.d.key === "tovForced") && RB.units.some(u => u.label === "Scoring efficiency vs defense" && u.d.key === "drtg"), RB.units.map(u => u.label + ":" + u.d.key));
const BL0 = buildLeague("NBA", [{ id: "2", j: fx.NBA["2"] }, { id: "8", j: fx.NBA["8"] }]);
check("...and fall back to the team's own defensive numbers when not", matchupReport("NBA", BL0, "8", "2").units.some(u => u.label === "Ball security vs pressure" && u.d.key === "stl"));
check("games on file kept per team", BL.teams["2"].nA === 9);

// 2 · ranking: direction-aware, ties share a rank
const T = { a: { m: { ppg: 30, ppgA: 20, runRate: 60 } }, b: { m: { ppg: 25, ppgA: 25, runRate: 40 } }, c: { m: { ppg: 25, ppgA: 30, runRate: 50 } } };
const lg = rankLeague(T, "foot");
check("higher-is-better ranks the most first", T.a.r.ppg === 1 && T.b.r.ppg === 2 && T.c.r.ppg === 2, [T.a.r, T.b.r, T.c.r]);
check("lower-is-better ranks the fewest first", T.a.r.ppgA === 1 && T.c.r.ppgA === 3);
check("style metric ranks the most first (run-heaviest = 1st)", T.a.r.runRate === 1 && T.b.r.runRate === 3);
check("league average and count", near(lg.avg.ppg, 80 / 3) && lg.n.ppg === 3);

// 3 · a full synthetic league: OKST and KU plus eight teams spread around them
const variants = [];
for (let i = 0; i < 8; i++) {
  const f = 0.7 + i * 0.08, j = JSON.parse(JSON.stringify(fx.CFB["2305"]));
  for (const part of [j.results.stats.categories, j.results.opponent]) for (const c of part) for (const s of c.stats) if (typeof s.value === "number") s.value = s.value * (part === j.results.opponent ? 2 - f : f);
  variants.push({ id: 900 + i, j });
}
const F = buildLeague("CFB", [{ id: 197, j: fx.CFB["197"], row: [2026, 12, 41.75, 30.9, 30, "college-football", "OKST"] }, { id: 2305, j: fx.CFB["2305"], row: [2026, 12, 31.5, 26.4, 30, "college-football", "KU"] }, ...variants]);
check("league builds every team with an abbreviation", Object.keys(F.teams).length === 10 && F.teams["197"].abbr === "OKST", Object.keys(F.teams));
check("numbers are rounded for the file", String(F.teams["197"].m.ypp).length <= 6, F.teams["197"].m.ypp);
const R = matchupReport("CFB", F, 197, 2305);
check("report names the sides", R.nm.away === "OKST" && R.nm.home === "KU", R.nm);
check("units both ways", R.units.filter(u => u.att === "away").length === 7 && R.units.filter(u => u.att === "home").length === 7, R.units.length);
const run = R.units.find(u => u.att === "away" && u.label === "Run game");
check("run game lines OKST's yards a carry against KU's yards a carry allowed", run.o.key === "ypc" && run.d.key === "ypcA" && run.o.v === 5.2 && near(run.d.v, 4.124), run);
check("each cell carries value, rank and league size", run.o.rank >= 1 && run.o.n === 10 && /of 10$/.test(run.d.rankTxt), run.o);
check("edge sign: positive favors the offense", R.units.every(u => (u.edge > 0) === ((1 - (u.o.rank - 1) / 9) > (1 - (u.d.rank - 1) / 9)) || u.edge === 0));
check("mismatch sentences only for real gaps, at most four", R.top.length <= 4 && R.units.filter(u => Math.abs(u.edge) >= 0.18).length >= R.top.length, R.top);
check("mismatch sentences name both teams and both ranks", R.top.every(t => /OKST/.test(t) && /KU/.test(t) && /\d+(st|nd|rd|th)/.test(t)), R.top);
check("identity reads come with the number behind them", ["away", "home"].every(s => [...R.identity[s].off, ...R.identity[s].def].every(x => /\(.+\d.+\)/.test(x))), R.identity);
check("KU is run-first (most runs in this league)", R.identity.home.off.some(x => /^run-first/.test(x)), R.identity.home);
check("style against scheme: KU's run lean runs into OKST's run defense", R.schemes.some(x => x.side === "home" && x.k === "runRate" && x.d.key === "ypcA"), R.schemes.map(x => x.txt));
check("duels: tempo head to head", R.duels.length === 1 && R.duels[0].a.key === "plays");
check("missing team -> no report (nothing invented)", matchupReport("CFB", F, 197, 1) === null && matchupReport("CFB", null, 197, 2305) === null);

// 4 · soccer files hold several leagues; the report finds the one with both teams
const S = { leagues: { "eng.1": { season: { name: "2026-27 English Premier League" }, ...buildLeague("Soccer", [{ id: 359, j: fx.Soccer["359"] }, { id: 363, j: fx.Soccer["363"] }]) }, "esp.1": buildLeague("Soccer", []) } };
const RS = matchupReport("Soccer", S, 359, 363, { away: "ARS", home: "CHE" });
check("soccer: the right league is found without a slug", RS && RS.units.length === 8 && RS.season?.name === "2026-27 English Premier League", RS?.season);
check("soccer: with a slug too", matchupReport("Soccer", S, 359, 363, {}, "eng.1")?.units.length === 8);

// 5 · where the data job asks ESPN
check("football and baseball read the site API", /site\.api\.espn\.com.*football\/college-football\/teams\/197\/statistics$/.test(statsUrl("CFB", "college-football", 197)) && /baseball\/mlb\/teams\/10\/statistics\?season=2026&seasontype=2$/.test(statsUrl("MLB", "mlb", 10, { year: 2026 })));
check("basketball / hockey read the core API at the regular season", statsUrl("NBA", "nba", 2, { year: 2027, type: 2 }).endsWith("/basketball/leagues/nba/seasons/2027/types/2/teams/2/statistics"));
check("offseason / playoffs still read the regular season (WNBA in November)", statsUrl("WNBA", "wnba", 5, { year: 2026, type: 4 }).endsWith("/seasons/2026/types/2/teams/5/statistics"));
check("soccer reads type 1 whatever the season type says", statsUrl("Soccer", "eng.1", 359, { year: 2026, type: 14308 }).endsWith("/soccer/leagues/eng.1/seasons/2026/types/1/teams/359/statistics"));

// 6 · display only: the engine never imports matchups
const app = readFileSync(new URL("../src/boardroom.jsx", import.meta.url), "utf8") + readFileSync(new URL("../src/tracker.js", import.meta.url), "utf8").replace(/^export /gm, "");   // the engine moved to src/tracker.js
const engineFns = ["function runSimulations", "function priceGame", "function candidates", "function pickBar", "const blendPrior", "function livePrice", "function voteBet", "const fairPrices"];
const bodies = engineFns.map(f => { const i = app.indexOf(f); if (i < 0) return ""; const m = app.slice(i + 10).search(/\n(function |const |async function )/); return app.slice(i, m < 0 ? undefined : i + 10 + m); });
check("pricing and pick code never reads the matchups", bodies.every(b => b && !/muReport|matchupReport|MU_FILES|loadMatchups/.test(b)), engineFns.filter((f, i) => !bodies[i] || /muReport|matchupReport|MU_FILES/.test(bodies[i])));

console.log(`matchups: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
