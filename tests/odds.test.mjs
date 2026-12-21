// Sportsbook odds from The Odds API (src/odds.js): parsing, the books' consensus (the market the engine reads), best
// price per side, matching to ESPN's games, pacing to the plan's credits, and the key never leaving the environment.
import { readFileSync } from "fs";
import { parseEvent, consensus, nameScore, matchEvents, storeEvent, pace, oddsUrl, eventsUrl, oddsHeaders, amToProb, probToAm, ODDS_KEYS } from "../src/odds.js";
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) pass++; else { fail++; console.log("  FAIL:", n, d === undefined ? "" : JSON.stringify(d).slice(0, 400)); } };
// the v4 /odds shape (the-odds-api.com/liveapi/guides/v4)
const bk = (key, title, h, a, sp, tot, draw) => ({ key, title, last_update: "2026-12-01T00:00:00Z", markets: [
  { key: "h2h", outcomes: [{ name: "Kansas City Chiefs", price: h }, { name: "Las Vegas Raiders", price: a }, ...(draw != null ? [{ name: "Draw", price: draw }] : [])] },
  { key: "spreads", outcomes: [{ name: "Kansas City Chiefs", price: sp[1], point: sp[0] }, { name: "Las Vegas Raiders", price: sp[2], point: -sp[0] }] },
  { key: "totals", outcomes: [{ name: "Over", price: tot[1], point: tot[0] }, { name: "Under", price: tot[2], point: tot[0] }] }] });
const EV = { id: "abc123", sport_key: "americanfootball_nfl", commence_time: "2026-12-07T18:00:00Z", home_team: "Kansas City Chiefs", away_team: "Las Vegas Raiders",
  bookmakers: [bk("draftkings", "DraftKings", -400, 310, [-9.5, -110, -110], [44.5, -110, -110]), bk("fanduel", "FanDuel", -380, 320, [-9.5, -108, -112], [44.5, -105, -115]),
    bk("betmgm", "BetMGM", -420, 300, [-10, -105, -115], [45, -110, -110]), bk("caesars", "Caesars", -390, 315, [-9.5, -112, -108], [44.5, -110, -110])] };
const e = parseEvent(EV);
check("parse: every book, moneyline / spread / total", Object.keys(e.books).length === 4 && e.books.fanduel.ml.away === 320 && e.books.betmgm.sp.home[0] === -10 && e.books.draftkings.tot.line === 44.5, e.books.fanduel);
const c = consensus(e.books);
check("consensus spread: the median line across the books (away +9.5)", c.awaySpread === 9.5, c);
check("consensus total: the median line (44.5)", c.total === 44.5, c);
check("consensus moneyline: median price, vig kept (favorite still favored)", c.homeML < -350 && c.homeML > -420 && c.awayML > 300 && c.awayML < 320, c);
check("best price per side, with the book", c.best.awayML.price === 320 && c.best.awayML.book === "FanDuel" && c.best.homeML.price === -380 && c.best.over.price === -105 && c.best.over.book === "FanDuel", c.best);
check("best spread price only among books at the consensus line", c.best.awaySpread.book !== "BetMGM", c.best.awaySpread);
check("n books", c.n === 4);
check("american <-> probability round trip", probToAm(amToProb(-110)) === -110 && probToAm(amToProb(250)) === 250);
const soc = parseEvent({ ...EV, sport_key: "soccer_epl", bookmakers: [bk("dk", "DK", 150, 180, [-0.5, -110, -110], [2.5, -120, 100], 240)] });
check("soccer: the draw price is kept", consensus(soc.books).drawML === 240, consensus(soc.books));
check("a book with no markets is left out", Object.keys(parseEvent({ ...EV, bookmakers: [{ key: "x", title: "X", markets: [] }] }).books).length === 0);

// matching to ESPN
check("names: books' full names vs ESPN's", nameScore("Oklahoma State Cowboys", "Oklahoma State Cowboys") === 1 && nameScore("Manchester United", "Manchester United FC") === 1 && nameScore("Kansas City Chiefs", "Kansas City Royals") < 1);
const espn = [{ id: "401", date: "2026-12-07T18:00Z", home: { name: "Kansas City Chiefs" }, away: { name: "Las Vegas Raiders" } }, { id: "402", date: "2026-12-07T18:00Z", home: { name: "New York Jets" }, away: { name: "Buffalo Bills" } }];
const M = matchEvents([e], espn);
check("match: same teams within 3 hours", M["401"]?.e.oid === "abc123" && !M["402"], Object.keys(M));
check("match: not when the start is a day off", Object.keys(matchEvents([{ ...e, t: "2026-12-08T18:00:00Z" }], espn)).length === 0);
const sw = matchEvents([{ ...e, home: "Las Vegas Raiders", away: "Kansas City Chiefs", books: { dk: { title: "DK", ml: { home: 310, away: -400 }, sp: { home: [9.5, -110], away: [-9.5, -110] } } } }], espn);
check("match: teams listed the other way round (neutral site) are flipped to ESPN's home/away", sw["401"]?.swapped === true && storeEvent(sw["401"].e, true).books.dk.ml.home === -400 && storeEvent(sw["401"].e, true).cons.awaySpread === 9.5, sw);

// pacing
const p500 = pace({ remaining: 500, nKeys: 17, now: Date.parse("2026-12-01T00:00:00Z") });
check("pace: a 500-credit month across 17 sports pulls each about once a day (Pinnacle moneylines, 1 credit a call)", p500.minutes > 0.6 * 1440 && p500.minutes < 1.6 * 1440, p500);
const pBig = pace({ remaining: 20000, nKeys: 17, now: Date.parse("2026-12-01T00:00:00Z") });
check("pace: a big plan pulls often (never under 10 minutes)", pBig.minutes >= 10 && pBig.minutes < 120, pBig);
check("pace: nothing left past the reserve -> stop", pace({ remaining: 20, nKeys: 5 }).minutes === Infinity);

// the key: header only, never in a URL
check("the key goes in a header, never in a URL", !/apiKey|api_key/i.test(oddsUrl("basketball_nba")) && !/apiKey/i.test(eventsUrl("basketball_nba")) && oddsHeaders("k")["x-api-key"] === "k");
check("every sport mapped", ["NFL", "CFB", "NBA", "WNBA", "CBB", "CBBW", "NHL", "MLB", "Soccer"].every(s => ODDS_KEYS[s]?.length));
const job = readFileSync(new URL("../scripts/update-data.mjs", import.meta.url), "utf8"), wf = readFileSync(new URL("../.github/workflows/site.yml", import.meta.url), "utf8");
check("the job reads the key only from the environment and never writes or logs it", /process\.env\.ODDS_API_KEY/.test(job) && !/write\([^)]*apiKey/.test(job) && !/console\.log\([^)]*apiKey/.test(job) && /ODDS_API_KEY: "\$\{\{ secrets\.ODDS_API_KEY \}\}"/.test(wf));
const app = readFileSync(new URL("../src/boardroom.jsx", import.meta.url), "utf8") + readFileSync(new URL("../src/tracker.js", import.meta.url), "utf8").replace(/^export /gm, "");   // the engine moved to src/tracker.js
check("the engine reads the books' consensus before a game (not live)", /booksMarket\(sport, g\) \|\| g\.mkt/.test(app) && /g\.state === "in" \|\| g\.state === "post"\) return null/.test(app));
console.log(`odds: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
