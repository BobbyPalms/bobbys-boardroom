// Dec 16: trusted prices (a book that hasn't moved while the market did, or a smaller book's off-market line that no
// major book confirms, is passed over for the next best price) and one side per market per game.
import { build } from "esbuild";
import { mkdtempSync, readFileSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { consensus, priceTrust, MAJOR } from "../src/odds.js";
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) pass++; else { fail++; console.log("  FAIL:", n, d === undefined ? "" : JSON.stringify(d).slice(0, 500)); } };
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const at = new Date().toISOString(), B = (title, away, home, extra = {}) => ({ title, ml: { away, home }, at, u: at, ...extra });

// the real case: Longwood @ Elon, Dec 16. Parx +195 on Longwood and bet365 -155 on Elon add to 94.7%
const elon = { draftkings: B("DraftKings", 150, -180), fanduel: B("FanDuel", 148, -178), betmgm: B("BetMGM", 150, -180), williamhill_us: B("Caesars", 145, -175), bet365: B("bet365", 135, -155), parx: B("Parx", 195, -240), fanatics: B("Fanatics", 150, -182) };
const raw = consensus(elon), tr = consensus(elon, { trust: true });
check("without trust, the best Longwood price is Parx +195", raw.best.awayML.book === "Parx" && raw.best.awayML.price === 195, raw.best.awayML);
check("with trust, Parx +195 is passed over (its whole line is off the market, no major book confirms)", tr.best.awayML.book !== "Parx" && tr.best.awayML.price === 150, tr.best.awayML);
check("...and it says why", tr.skipped?.some(x => x.book === "Parx" && x.side === "away" && /smaller book's line .* off the market/.test(x.why)), tr.skipped);
check("the two best prices no longer add to under 100%", (() => { const d = a => (a > 0 ? 1 + a / 100 : 1 + 100 / -a); return 1 / d(tr.best.awayML.price) + 1 / d(tr.best.homeML.price) >= 1; })(), tr.best);
check("a major book is never passed over for being off the market (bet365 -155 stays the best Elon price)", tr.best.homeML.book === "bet365" && tr.best.homeML.price === -155);
check("the fair price itself is unchanged by trust (it never picks prices)", JSON.stringify(tr.fair) === JSON.stringify(raw.fair));
check("trust is off by default (live prices and the bad-listing check stay as they were)", !raw.skipped);

// a smaller book confirmed by a major: the market really is loose on that side
const conf = { ...elon, betmgm: B("BetMGM", 175, -200), parx: B("Parx", 180, -215) };   // BetMGM +175 is 2% over the ~37% fair
check("a smaller book's price counts when a major book also prices that side 1%+ over fair", consensus(conf, { trust: true }).best.awayML.book === "Parx");
// a smaller book with a low margin on one side but its line in step with the market
const lowvig = { ...elon, parx: B("Parx", 160, -178) };
check("a smaller book whose own line agrees with the market counts (only its margin is lower)", consensus(lowvig, { trust: true }).best.awayML.book === "Parx", consensus(lowvig, { trust: true }).skipped);

// price age: a book that hasn't moved while the books' fair price for that side fell
const hist = [["2026-12-16T18:00:00Z", 0.60, 0.40], ["2026-12-16T21:00:00Z", 0.66, 0.34]];
const aged = { ...elon, fanduel: B("FanDuel", 160, -190, { chg: { ml: "2026-12-16T18:30:00Z" } }) };
const ta = consensus(aged, { trust: true, hist });
check("price age: FanDuel +160 unchanged since the fair chance was 40% (now ~35%) is passed over, major book or not", ta.best.awayML.book !== "FanDuel" && ta.skipped?.some(x => x.book === "FanDuel" && /hasn't moved since/.test(x.why)), ta.skipped);
const moved = { ...elon, fanduel: B("FanDuel", 160, -190, { chg: { ml: "2026-12-16T21:30:00Z" } }) };
check("price age: the same price changed after the move counts", consensus(moved, { trust: true, hist }).best.awayML.book === "FanDuel");
check("the major books are the market makers", ["draftkings", "fanduel", "betmgm", "williamhill_us", "bet365", "pinnacle", "circasports"].every(k => MAJOR.has(k)) && !MAJOR.has("parx"));
check("priceTrust with no fair price says nothing", priceTrust("parx", elon.parx, "ml", "away", {}, null, null) === null);

// the data job stamps when each book's price last changed
const ud = readFileSync(join(root, "scripts/update-data.mjs"), "utf8");
check("the data job stamps each book's last price change (chg) on every pull", /chg\[mk\] = p\?\.\[mk\] && JSON\.stringify\(p\[mk\]\) === JSON\.stringify\(b\[mk\]\)/.test(ud));
const tr2 = readFileSync(join(root, "scripts/track.mjs"), "utf8");
check("price alerts use trusted prices too", /trust: true, hist: f\.hist/.test(tr2));

// ---- one side per market per game ----
const out = join(mkdtempSync(join(tmpdir(), "bbtr-")), "engine.mjs"), mem = new Map();
globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: () => null, length: 0 };
await build({ entryPoints: [join(root, "src/boardroom.jsx")], bundle: true, platform: "node", format: "esm", outfile: out, jsx: "automatic", loader: { ".jsx": "jsx" }, define: { "process.env.NODE_ENV": '"production"', __BUILD__: '"test"' }, logLevel: "error" });
const { engine: E, tracker: T } = await import(out);
const bets = [{ market: "ML", side: "away", mev: 0.04, practice: true, bar: "Practice pick" }, { market: "ML", side: "home", mev: 0.025, practice: true, bar: "Practice pick" }, { market: "TOT", side: "over", mev: 0.03, practice: true, bar: "Practice pick" }];
E.twoWayBar(bets);
check("both moneyline sides 2%+ over fair at once: neither is a bet", bets[0].practice === false && bets[1].practice === false && /one of the prices is stale/.test(bets[0].bar) && bets[0].twoWay, bets);
check("...and a market with one side over is untouched", bets[2].practice === true && !bets[2].twoWay);
// the tracker logs one side per market
const day = new Date(Date.now() + 864e5).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const rec = (k, side, odds) => ({ key: "CBB|" + day + "|LONG@ELON", sport: "CBB", day, time: "11:59 PM ET", source: "slate", at: Date.now(), away: { abbr: "LONG" }, home: { abbr: "ELON" }, mkt: { homeML: -155, awayML: 195 }, p: { h: 0.6, a: 0.4 },
  plays: [{ key: k, market: "ML", side, odds, wc: 0.4, fair: 0.36, ev: 0.05, edge: 4, mev: 0.03, stake: 0.2, book: "Parx" }], pick: null, practice: k, grade: "PRACTICE", v: 7 });
T.trackUpsert(rec("ml-away", "away", 195));
T.trackUpsert(rec("ml-home", "home", -155));
const g = T.trackLoad().games["CBB|" + day + "|LONG@ELON"];
check("the tracker never logs the other side of a market already logged", g.entries?.length === 1 && g.entries[0].side === "away", g.entries);
// the proof: an older pair's later side is left out; a bad listing doesn't block
const D = E.v7Dups([{ v: 7, market: "ML", side: "away", at: 1 }, { v: 7, market: "ML", side: "home", at: 2 }, { v: 7, market: "TOT", side: "over", at: 3 }]);
check("proof: the later opposite side is left out, the first and other markets stay", D.size === 1 && [...D][0].side === "home");
check("proof: a bad listing (10%+ gap) doesn't block the other side", E.v7Dups([{ v: 7, market: "ML", side: "away", at: 1, ev: 1.1 }, { v: 7, market: "ML", side: "home", at: 2, ev: 0.04 }]).size === 0);
console.log(`trust: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
