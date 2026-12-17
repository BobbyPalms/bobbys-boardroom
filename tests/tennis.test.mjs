// Dec 14: tennis priced like the team sports. Action Network's tennis board (players, not teams) parsed into books,
// matched to ESPN's matches by surname, and the v7 gate (books' fair price, best book price, practice until proven).
import { build } from "esbuild";
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { parseANBoard, matchEvents, consensus } from "../src/odds.js";
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) pass++; else { fail++; console.log("  FAIL:", n, d === undefined ? "" : JSON.stringify(d).slice(0, 400)); } };
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// ---- Action Network's tennis board: "competitions" with "competitors" (players) marked home / away ----
const ml = (book, away, home) => ({ event: { moneyline: [{ book_id: book, type: "moneyline", side: "away", odds: away, is_live: false, line_status: "normal" }, { book_id: book, type: "moneyline", side: "home", odds: home, is_live: false, line_status: "normal" }] } });
const comp = (id, home, away, markets, status = "scheduled") => ({ id, league_name: "atp", status, start_time: "2027-01-05T02:00:00.000Z",
  competitors: [{ id: 1, side: "home", type: "player", player: { full_name: home } }, { id: 2, side: "away", type: "player", player: { full_name: away } }], markets });
const board = { competitions: [
  comp(1, "Alexander Zverev", "Alex de Minaur", { 68: ml(68, 150, -180), 69: ml(69, 145, -175), 75: ml(75, 155, -190), 79: ml(79, 150, -182), 13: ml(13, 148, -178), 2988: ml(2988, 175, -185), 71: ml(71, 150, -180) }),
  comp(2, "Alexander Bublik", "Tommy Paul", { 68: ml(68, -120, 100) }),
  comp(3, "Old Match", "Done Player", { 68: ml(68, -120, 100) }, "complete"),
] };
const ev = parseANBoard(board, "2027-01-05T01:00:00.000Z");
check("tennis board: scheduled matches parsed, players as home/away", ev.length === 2 && ev[0].home === "Alexander Zverev" && ev[0].away === "Alex de Minaur" && Object.keys(ev[0].books).length === 7, ev.map(e => [e.home, e.away, Object.keys(e.books).length]));
check("tennis board: a finished match is skipped", !ev.some(e => e.home === "Old Match"));
check("team boards still parse (games, teams)", parseANBoard({ games: [{ id: 9, status: "scheduled", start_time: "2027-01-05T00:00:00Z", home_team_id: 1, away_team_id: 2, teams: [{ id: 1, full_name: "Home Team" }, { id: 2, full_name: "Away Team" }], markets: { 68: ml(68, 110, -130) } }] }).length === 1);
// ESPN stores player a as away, b as home; the books may list them the other way round
const espn = [{ id: "e1", date: "2027-01-05T02:00:00Z", away: { name: "Alexander Zverev" }, home: { name: "Alex De Minaur" } }, { id: "e2", date: "2027-01-05T02:30:00Z", away: { name: "Tommy Paul" }, home: { name: "Alexander Bublik" } }];
const m = matchEvents(ev, espn, { strict: true });
check("tennis matching: both matches found, the first flipped to ESPN's order", m.e1?.e.oid === "an1" && m.e1.swapped === true && m.e2?.e.oid === "an2" && m.e2.swapped === false, Object.fromEntries(Object.entries(m).map(([k, v]) => [k, [v.e.oid, v.swapped]])));
// first names repeat across a draw: Zverev's match must never match "Alexander Bublik v Alex de Minaur"
const trap = [{ oid: "x", t: "2027-01-05T02:00:00Z", home: "Alexander Bublik", away: "Alex de Minaur", books: {} }];
check("tennis matching: a shared first name is not a match (strict)", !matchEvents(trap, [espn[0]], { strict: true }).e1);
check("team matching is unchanged without strict", Object.keys(matchEvents(trap, [espn[0]])).length <= 1);

// ---- the engine: tennis on the v7 gate ----
const out = join(mkdtempSync(join(tmpdir(), "bbtn-")), "engine.mjs"), mem = new Map();
globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: () => null, length: 0 };
await build({ entryPoints: [join(root, "src/boardroom.jsx")], bundle: true, platform: "node", format: "esm", outfile: out, jsx: "automatic", loader: { ".jsx": "jsx" }, define: { "process.env.NODE_ENV": '"production"', __BUILD__: '"test"' }, logLevel: "error" });
const { engine: E, tracker: T } = await import(out);
const at = new Date().toISOString(), B = (away, home) => ({ ml: { away, home }, at, u: at });
// seven books: de Minaur (away, player a) about 37% fair; BetMGM at +175 is a 2% gap on him
// (a major book, BetMGM: since Dec 16 a smaller book's off-market price needs a major book to confirm it)
const books = { draftkings: B(150, -180), fanduel: B(145, -175), betmgm: B(175, -205), bet365: B(150, -182), williamhill_us: B(148, -178), fanatics: B(155, -190), betrivers: B(150, -180) };
T.BOOKS_SET("Tennis", { e1: { books, at } });
const match = { id: "e1", a: { id: "1", name: "Alex de Minaur" }, b: { id: "2", name: "Alexander Zverev" }, date: "2027-01-05T02:00:00Z", known: true };
const c = consensus(books), fa = c.fair.ml.away;
const V = E.tennisV7(match, fa + 0.01, "Tennis");
const away = V.bets.find(b => b.side === "away");
check("tennis v7: both moneylines priced at the best book", V.bets.length === 2 && away.odds === 175 && /betmgm|BetMGM/.test(away.label), V.bets.map(b => b.label));
check("tennis v7: the gap is measured against the books' fair price (+175 at a 37% fair = 2%)", away.mev >= 0.02 && away.mev < 0.03 && away.fairN === 7 && Math.abs(away.fair - fa) < 1e-9, away);
check("tennis v7: no closing-line proof yet, so it's a practice pick", V.status === "pass" && V.practice?.key === "ml-away" && V.grade === "PRACTICE" && /Practice pick/.test(away.bar), V);
const against = E.tennisV7(match, fa - 0.10, "Tennis");
check("tennis v7: the model against the side makes it a pass", against.status === "pass" && !against.practice && /against this side/.test(against.bets.find(b => b.side === "away").bar));
T.BOOKS_SET("Tennis", {});
const none = E.tennisV7(match, 0.6, "Tennis");
check("tennis v7: no book price = the model's lean, said plainly", none.status === "model" && none.bets.length === 0 && /No sportsbook prices/.test(none.gate));
check("tennis v7: Kalshi is never a venue", V.bets.every(b => !b.venue));

// ---- tracked like the team sports ----
T.BOOKS_SET("Tennis", { e1: { books, at } });
const day = new Date(Date.now() + 864e5).toISOString();
const x = { ...match, date: day, pA: fa + 0.01, fav: "a", v7: E.tennisV7(match, fa + 0.01, "Tennis") };
T.trackIndiv({ sport: "Tennis", list: [x] });
const rec = Object.values(T.trackLoad().games).find(g => g.sport === "Tennis" && g.eid === "e1");
check("tracked: v7 record with both priced plays and the practice pick", rec && rec.v === 7 && rec.plays.length === 2 && rec.practice === "ml-away" && rec.pick === null, rec);
check("tracked: the practice entry is logged at the book price", rec.entries?.length === 1 && rec.entries[0].practice && rec.entries[0].odds === 175, rec.entries);
check("tracked: the market snapshot carries the books' fair price for the close", Array.isArray(rec.mkt?.fair?.ml) && Math.abs(rec.mkt.fair.ml[1] - fa) < 0.001, rec.mkt);
// graded: away (player a) wins; closing-line value against the snapshot's fair price
const st = T.trackLoad(); st.games[rec.key].day = "2026-12-01"; T.trackSave(st);
const L = E.learnFrom((() => { const s2 = T.trackLoad(); const g = s2.games[rec.key]; g.result = { as: 1, hs: 0 }; g.entries = g.entries.map(e => ({ ...e, ...T.clvOf(e, g, "Tennis"), res: "W", u: 1.75 })); return s2.games; })(), "Tennis");
check("learned: tennis gets a v7 closing-line proof like any sport", L.clv7?.ML?.n === 1 && L.clv7.ML.mean > 0.015, L.clv7);
console.log(`tennis: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
