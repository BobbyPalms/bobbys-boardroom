// Outside tickets (a sportsbook slip read from a screenshot) on the bet slips server, end to end on SQLite + mocked ESPN:
// placing one (props, a same-game parlay priced by its payout, a late upload), grading props from the box score,
// settling a prop by hand, taking one back; plus the screenshot text parser.
import { build } from "esbuild";
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) pass++; else { fail++; console.log("  FAIL:", n, d === undefined ? "" : JSON.stringify(d).slice(0, 500)); } };
const root = join(dirname(fileURLToPath(import.meta.url)), ".."), out = join(mkdtempSync(join(tmpdir(), "bbapi-")), "api.mjs");
await build({ entryPoints: [join(root, "functions/api/[[path]].js")], bundle: true, platform: "neutral", format: "esm", outfile: out, logLevel: "error" });
const { onRequest, findDups } = await import(out);

// ---- D1 on SQLite ----
const db = new DatabaseSync(":memory:");
const stmt = (sql, args = []) => ({
  bind: (...a) => stmt(sql, a),
  first: async () => { const r = db.prepare(sql).get(...args); return r ? { ...r } : null; },
  all: async () => ({ results: db.prepare(sql).all(...args).map(r => ({ ...r })) }),
  run: async () => { db.prepare(sql).run(...args); return { success: true }; },
  _run() { db.prepare(sql).run(...args); },
});
const DB = { prepare: sql => stmt(sql), batch: async list => { for (const s of list) s._run(); return []; } };

// ---- ESPN: two NBA games tomorrow, one soccer game, one already live ----
const soon = new Date(Date.now() + 3 * 3600e3).toISOString();
const games = {
  "401": { sport: "basketball/nba", date: soon, state: "pre", away: ["LAL", "Los Angeles Lakers", "Lakers"], home: ["BOS", "Boston Celtics", "Celtics"], as: "", hs: "" },
  "402": { sport: "basketball/nba", date: soon, state: "pre", away: ["PHI", "Philadelphia 76ers", "76ers"], home: ["DET", "Detroit Pistons", "Pistons"], as: "", hs: "" },
  "403": { sport: "basketball/nba", date: new Date(Date.now() - 3600e3).toISOString(), state: "in", away: ["MIL", "Milwaukee Bucks", "Bucks"], home: ["NYK", "New York Knicks", "Knicks"], as: "50", hs: "48" },
  "501": { sport: "soccer/uefa.champions", date: soon, state: "pre", away: ["RMA", "Real Madrid", "Real Madrid"], home: ["AEK", "AEK Athens", "AEK"], as: "", hs: "" },
};
const ev = (id, g) => ({ id, date: g.date, competitions: [{ id, date: g.date, status: { type: { state: g.state, completed: g.state === "post", shortDetail: g.state === "post" ? "Final" : "" } }, competitors: [
  { homeAway: "away", score: g.as, winner: g.state === "post" && +g.as > +g.hs, team: { abbreviation: g.away[0], displayName: g.away[1], shortDisplayName: g.away[2], name: g.away[2] } },
  { homeAway: "home", score: g.hs, winner: g.state === "post" && +g.hs > +g.as, team: { abbreviation: g.home[0], displayName: g.home[1], shortDisplayName: g.home[2], name: g.home[2] } }] }] });
let espnCalls = 0;
// Kalshi markets the scoreboards don't carry (an ITF match)
const kalshiMarkets = { "KXITFMATCH-26NOV09DUMHEI-HEI": { ticker: "KXITFMATCH-26NOV09DUMHEI-HEI", event_ticker: "KXITFMATCH-26NOV09DUMHEI", title: "Dummer Macedo vs Heineberg", yes_sub_title: "Eduardo Heineberg", status: "active", result: "", close_time: new Date(Date.now() + 864e5).toISOString() } };
const kalshiSeen = []; let kalshi204 = false;
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(String(url));
  const mk = u.pathname.match(/\/markets\/([\w.-]+)$/);
  if (/kalshi/.test(u.host) && mk && kalshiMarkets[mk[1]]) return new Response(JSON.stringify({ market: kalshiMarkets[mk[1]] }), { status: 200 });
  if (/kalshi/.test(u.host) && mk) return new Response(JSON.stringify({ error: "not found" }), { status: 404 });
  if (/kalshi/.test(u.host) && globalThis.__kx && await globalThis.__kx(u, opts)) return globalThis.__kxRes;
  if (/kalshi/.test(u.host)) { kalshiSeen.push({ url: String(url), method: opts.method, headers: opts.headers, body: opts.body }); if (kalshi204) return new Response(null, { status: 204 }); return new Response(JSON.stringify({ balance: 12345, order_id: "ord-1", fill_count: "17.85" }), { status: 200, headers: { "content-type": "application/json" } }); }
  espnCalls++;
  const sm = u.pathname.match(/sports\/(.+)\/summary/);
  if (sm && globalThis.__summary) return new Response(JSON.stringify(globalThis.__summary(u.searchParams.get("event"))), { status: 200 });
  const m = u.pathname.match(/sports\/(.+)\/scoreboard/);
  if (!m) return new Response("", { status: 404 });
  return new Response(JSON.stringify({ leagues: [{ abbreviation: "X" }], events: Object.entries(games).filter(([, g]) => g.sport === m[1]).map(([id, g]) => ev(id, g)) }), { status: 200 });
};
const env = { DB, DEV_LOGIN: "1" };
const call = async (who, method, path, body) => {
  const req = new Request(`https://bobbys-boardroom.pages.dev/api/${path}`, { method, headers: { "x-dev-email": who || "", "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const res = await onRequest({ request: req, env, params: { path: path.split("?")[0].split("/") } });
  return { status: res.status, j: await res.json() };
};
const legNBA = (pick, eventId, market, side, line, odds) => ({ pick, sport: "NBA", league: "nba", eventId, date: games[eventId].date, market, side, line, odds });

import { parseTicket } from "../src/ticket.js";
await call("bob@x.com", "POST", "me", { username: "BobbyPalmTrees" });
await call("amy@x.com", "POST", "me", { username: "AmyBets" });

// ---- the screenshot text -> a draft ticket ----
const SGP = `FanDuel\nSGP\n3 leg Same Game Parlay\n+596\nJalen Brunson Over 27.5\nJalen Brunson - Points\nKarl-Anthony Towns 10+ Rebounds\nKarl-Anthony Towns - Alt Rebounds\nOver 220.5\nTotal Points\nNew York Knicks @ Miami Heat\nWager $10.00\nTo Win $59.60\nTotal Payout $69.60`;
const t1 = parseTicket(SGP);
check("parser: FanDuel same-game parlay, stake, payout, price from the payout", t1.book === "FanDuel" && t1.sgp && t1.stake === 10 && t1.payout === 69.6 && t1.odds === 596, t1);
check("parser: two props and the game total", t1.legs.length === 3 && t1.legs[0].kind === "prop" && t1.legs[0].prop.player === "Jalen Brunson" && t1.legs[0].prop.stat === "points" && t1.legs[0].prop.line === 27.5
  && t1.legs[1].prop.stat === "rebounds" && t1.legs[1].prop.line === 9.5 && t1.legs[1].prop.player === "Karl-Anthony Towns" && t1.legs[2].kind === "team" && /over 220\.5/i.test(t1.legs[2].text), t1.legs);
const t2 = parseTicket(`DraftKings Sportsbook\nStraight\nKansas City Chiefs -3.5\n-110\nSpread\nBuffalo Bills @ Kansas City Chiefs\nWager $25.00\nTo Pay $47.73`);
check("parser: DraftKings straight spread with its odds", t2.book === "DraftKings" && t2.legs.length === 1 && t2.legs[0].text === "Kansas City Chiefs -3.5" && t2.legs[0].odds === -110 && t2.odds === -110 && !t2.sgp, t2);
const t3 = parseTicket(`2 Leg Parlay +264\nLos Angeles Lakers\nMoneyline -120\nGolden State Warriors @ Los Angeles Lakers\nOver 47.5 -110\nTotal Points\nBuffalo Bills @ Kansas City Chiefs\nWager $20.00 To Win $52.80`);
check("parser: a parlay across games: team + Moneyline, and a game total", t3.legs.length === 2 && t3.legs[0].text === "Los Angeles Lakers ML" && t3.legs[0].odds === -120 && /Buffalo Bills \/ Kansas City Chiefs Over 47\.5/.test(t3.legs[1].text) && t3.odds === 264 && !t3.sgp, t3.legs);
const t4 = parseTicket(`BetMGM\nTravis Kelce Anytime Touchdown Scorer +125\nBuffalo Bills at Kansas City Chiefs\nStake $5.00 Payout $11.25`);
check("parser: anytime TD prop (yes)", t4.book === "BetMGM" && t4.legs[0].prop.stat === "anytime_td" && t4.legs[0].prop.side === "yes" && t4.legs[0].prop.player === "Travis Kelce" && t4.legs[0].odds === 125, t4.legs);

// ---- placing an outside ticket ----
const prop = (pick, eventId, p, odds = "") => ({ pick, sport: "NBA", league: "nba", eventId, date: games[eventId].date, market: "prop", side: p.side, line: p.line, odds, prop: p });
let r = await call("bob@x.com", "POST", "slips", { stake: 10, outside: { book: "FanDuel", dec: 6.96, payout: 69.6, sgp: true }, legs: [
  prop("Tatum over 27.5 points", "401", { player: "Jayson Tatum", stat: "points", side: "over", line: 27.5 }),
  prop("Brown 10+ rebounds", "401", { player: "Jaylen Brown", stat: "rebounds", side: "over", line: 9.5 }),
  { pick: "LAL/BOS over 220.5", sport: "NBA", league: "nba", eventId: "401", date: games["401"].date, market: "total", side: "over", line: 220.5, odds: "" }] });
check("outside SGP placed at its own price (no leg odds needed)", r.status === 200 && r.j.slip.odds === 596 && r.j.slip.outside.book === "FanDuel" && r.j.slip.legs[0].prop.player === "Jayson Tatum" && r.j.slip.legs.length === 3, r.j);
const sgpId = r.j.slip.id;
check("a prop is only for an outside ticket", (await call("bob@x.com", "POST", "slips", { stake: 5, legs: [prop("x", "402", { player: "Joel Embiid", stat: "points", side: "over", line: 30.5 }, "-110")] })).status === 400);
check("a prop needs a player, stat and line", (await call("bob@x.com", "POST", "slips", { stake: 5, outside: { book: "FanDuel", dec: 2 }, legs: [prop("x", "402", { player: "", stat: "points", side: "over", line: 30.5 })] })).status === 400);
check("no payout and no leg odds: refused", (await call("bob@x.com", "POST", "slips", { stake: 5, outside: { book: "DraftKings" }, legs: [prop("x", "402", { player: "Joel Embiid", stat: "points", side: "over", line: 30.5 })] })).status === 400);
r = await call("amy@x.com", "POST", "slips", { stake: 20, outside: { book: "DraftKings" }, legs: [{ pick: "Bucks ML", sport: "NBA", league: "nba", eventId: "403", date: games["403"].date, market: "ml", side: "away", line: null, odds: "-150" }] });
check("uploaded after the game started: counts (marked late)", r.status === 200 && r.j.slip.legs[0].late === true && r.j.slip.odds === -150, r.j);
const lateId = r.j.slip.id;
check("an outside ticket can be taken back within 15 minutes", (await call("amy@x.com", "DELETE", `slips/${lateId}`)).status === 200);

// ---- grading: the game goes final, props from the box score ----
games["401"].state = "post"; games["401"].as = "101"; games["401"].hs = "125"; games["401"].date = new Date(Date.now() - 4 * 3600e3).toISOString();
const team = (id, abbr, players) => ({ team: { id, abbreviation: abbr }, statistics: [{ name: "", labels: ["MIN", "PTS", "FG", "3PT", "FT", "REB", "AST"], athletes: players.map(([n, pts, reb, ast]) => ({ athlete: { displayName: n }, stats: ["30", String(pts), "9-18", "3-7", "4-4", String(reb), String(ast)] })) }] });
globalThis.__summary = () => ({ header: { competitions: [{ status: { type: { state: "post" } }, competitors: [{ homeAway: "away", team: { id: "1", abbreviation: "LAL" }, score: "101" }, { homeAway: "home", team: { id: "2", abbreviation: "BOS" }, score: "125" }] }] },
  boxscore: { players: [team("1", "LAL", [["LeBron James", 25, 8, 9]]), team("2", "BOS", [["Jayson Tatum", 31, 7, 5], ["Jaylen Brown", 22, 10, 3]])] } });
// the grader keeps the slip's leg dates: move them into the past the way a real game ends
db.prepare("UPDATE slips SET legs = replace(legs, ?, ?)").run(JSON.stringify(soon).slice(1, -1), games["401"].date);
const mine = await call("bob@x.com", "GET", "slips");
const sg = mine.j.slips.find(x => x.id === sgpId);
check("props graded from the box score (31 > 27.5, 10 > 9.5) and the total (226 > 220.5): won at the ticket's price", sg && sg.status === "won" && sg.legs.every(l => l.res === "W") && sg.profit === 59.6, sg);
// a prop the box score can't grade, settled by hand
games["402"].date = new Date(Date.now() - 4 * 3600e3).toISOString(); games["402"].state = "post"; games["402"].as = "99"; games["402"].hs = "90";
r = await call("bob@x.com", "POST", "slips", { stake: 5, outside: { book: "Caesars", dec: 3 }, legs: [prop("Embiid double-double", "402", { player: "Joel Embiid", stat: "other", side: "yes", line: null })] });
check("a hand-settled prop: placeable (late, game over? refused)", r.status === 400, r.j);
games["402"].state = "in"; games["402"].as = "50"; games["402"].hs = "40";
r = await call("bob@x.com", "POST", "slips", { stake: 5, outside: { book: "Caesars", dec: 3 }, legs: [prop("Embiid double-double", "402", { player: "Joel Embiid", stat: "other", side: "yes", line: null })] });
check("a hand-settled prop placed while the game is live", r.status === 200, r.j);
const hid = r.j.slip.id;
check("only the owner settles it", (await call("amy@x.com", "POST", `slips/${hid}/legs/0`, { res: "W" })).status === 404);
r = await call("bob@x.com", "POST", `slips/${hid}/legs/0`, { res: "W" });
check("settled by hand: won", r.status === 200 && r.j.status === "won", r.j);
check("a team leg can't be settled by hand", (await call("bob@x.com", "POST", `slips/${sgpId}/legs/2`, { res: "L" })).status === 400);
const live = await call("amy@x.com", "GET", "tickets/past");
check("others see the outside ticket with its book", (live.j.tickets || []).some(t => t.id === sgpId && t.outside?.book === "FanDuel"), live.j);
console.log(`outside tickets: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
