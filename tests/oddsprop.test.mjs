// Property test for odds ingestion: for many generated book sets (Odds API and Action Network shapes, bad prices
// mixed in), whatever reaches consensus() is a real price (finite, |odds| >= 100), the fair chances sum to 1 and sit
// inside what the books' own prices allow. Seeded, so a failure reproduces.
import { parseEvent, parseAN, AN_BOOKS, consensus, saneBooks } from "../src/odds.js";
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) pass++; else { fail++; console.log("  FAIL:", n, d === undefined ? "" : JSON.stringify(d).slice(0, 400)); } };

let s = 20261220; const rnd = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)], between = (a, b) => a + rnd() * (b - a);
const BAD = [0, 50, -50, 99, -99, NaN, Infinity, -Infinity];
let injected = 0;
// the price a book posts for a true chance p with `vig` of margin (>= 1.5%, so the two sides always add to over 100%)
const am = (p, vig, bad = 0.12) => {
  if (rnd() < bad) { injected++; return pick(BAD); }
  const q = Math.min(0.95, Math.max(0.03, p * (1 + vig)));
  return q >= 0.5 ? -Math.round(100 * q / (1 - q)) : Math.round(100 * (1 - q) / q);
};
const q = a => (a < 0 ? -a / (-a + 100) : 100 / (a + 100));                        // implied chance of a price, by hand
const KEYS = ["pinnacle", "circasports", "betonlineag", "draftkings", "fanduel", "betmgm", "williamhill_us", "espnbet", "betrivers", "fanatics"];

// ---- generators ----
function oddsApiEvent() {
  const three = rnd() < 0.2, pH = between(0.15, 0.8), pD = three ? between(0.15, 0.3) : 0, ph = pH * (1 - pD), pa = (1 - pH) * (1 - pD);
  const line = pick([-6.5, -3.5, -1.5, 0, 2.5, 7.5]), tl = pick([5.5, 45.5, 220.5]), ps = between(0.4, 0.6), po = between(0.4, 0.6);
  const bookmakers = KEYS.slice().sort(() => rnd() - 0.5).slice(0, 1 + Math.floor(rnd() * 10)).map(key => {
    const vig = between(0.015, 0.06), markets = [];
    const out = [{ name: "H", price: am(ph, vig) }, { name: "A", price: am(pa, vig) }, ...(three ? [{ name: "Draw", price: am(pD, vig) }] : [])];
    markets.push({ key: "h2h", outcomes: out });
    if (rnd() < 0.8) markets.push({ key: "spreads", outcomes: [{ name: "H", price: am(ps, vig), point: line }, { name: "A", price: am(1 - ps, vig), point: -line }] });
    if (rnd() < 0.8) markets.push({ key: "totals", outcomes: [{ name: "Over", price: am(po, vig), point: tl }, { name: "Under", price: am(1 - po, vig), point: tl }] });
    return { key, title: key, markets };
  });
  return { id: "x", sport_key: "k", commence_time: "2026-12-20T20:00:00Z", home_team: "H", away_team: "A", bookmakers };
}
function anGame() {
  const pH = between(0.15, 0.8), ps = between(0.4, 0.6), po = between(0.4, 0.6), line = pick([-6.5, -3.5, 1.5, 7.5]), tl = pick([45.5, 220.5]);
  const o = (side, odds, value = 0) => ({ side, odds, value, is_live: false, line_status: "normal" });
  const markets = {};
  for (const id of Object.keys(AN_BOOKS).slice(0, 1 + Math.floor(rnd() * 10))) {
    const vig = between(0.015, 0.06);
    markets[id] = { event: { moneyline: [o("home", am(pH, vig)), o("away", am(1 - pH, vig))], spread: [o("home", am(ps, vig), line), o("away", am(1 - ps, vig), -line)], total: [o("over", am(po, vig), tl), o("under", am(1 - po, vig), tl)] } };
  }
  return { status: "scheduled", start_time: "2026-12-20T20:00:00Z", home_team_id: 1, away_team_id: 2, teams: [{ id: 1, full_name: "H" }, { id: 2, full_name: "A" }], markets };
}

// ---- the properties ----
const real = x => Number.isFinite(x) && Math.abs(x) >= 100;
const prices = c => [c.homeML, c.awayML, c.drawML, c.awaySpreadOdds, c.homeSpreadOdds, c.overOdds, c.underOdds, ...Object.values(c.best || {}).filter(v => v && typeof v === "object").map(v => v.price)].filter(x => x !== undefined && x !== null);
const lohi = (qs, i) => [Math.max(0, 1 - qs.reduce((t, v, j) => t + (j === i ? 0 : v), 0)), qs[i]];   // no-vig chance of side i: between 1 - (the others' implied) and its own implied chance
function props(tag, books) {
  for (const [k, b] of Object.entries(books)) {
    const all = [...(b.ml ? Object.values(b.ml) : []), ...(b.sp ? [b.sp.home[1], b.sp.away[1]] : []), ...(b.tot ? [b.tot.over, b.tot.under] : [])];
    if (!all.every(real)) { check(`${tag}: parser kept a bad price from ${k}`, false, b); return; }
  }
  const c = consensus(books);
  if (!Object.keys(books).length) return check(`${tag}: no books, no consensus`, c === null);
  if (!prices(c).every(real)) return check(`${tag}: a price that is not real reached consensus`, false, prices(c));
  if (c.fair?.ml) {
    const F = c.fair.ml, v = [F.home, F.away, ...(F.draw != null ? [F.draw] : [])], used = Object.values(saneBooks(books).books).filter(b => b.ml && (F.draw == null || Number.isFinite(b.ml.draw)));
    if (Math.abs(v.reduce((t, x) => t + x, 0) - 1) > 1e-9) return check(`${tag}: fair chances sum to 1`, false, F);
    const rng = v.map((_, i) => { const r = used.map(b => lohi([b.ml.home, b.ml.away, ...(F.draw != null ? [b.ml.draw] : [])].map(q), i)); return [Math.min(...r.map(x => x[0])), Math.max(...r.map(x => x[1]))]; });
    if (!v.every((x, i) => x >= rng[i][0] - 1e-9 && x <= rng[i][1] + 1e-9)) return check(`${tag}: fair ML inside the range the books allow`, false, { F, rng });
  }
  for (const [m, F, ks, get] of [["sp", c.fair?.sp?.home, "sp", b => [b.sp.home[1], b.sp.away[1]]], ["tot", c.fair?.tot?.over, "tot", b => [b.tot.over, b.tot.under]]]) {
    if (F == null) continue;
    const rs = Object.values(saneBooks(books).books).filter(b => b[ks]).map(b => lohi(get(b).map(q), 0));
    if (!(F > 0 && F < 1 && F >= Math.min(...rs.map(x => x[0])) - 1e-9 && F <= Math.max(...rs.map(x => x[1])) + 1e-9)) return check(`${tag}: fair ${m} inside the range the books allow`, false, { F, rs });
  }
  check(`${tag}: ok`, true);
}

let n = 0;
const N = 400;
for (let i = 0; i < N; i++) { const e = parseEvent(oddsApiEvent()); props(`odds-api #${i}`, e.books); n += Object.keys(e.books).length; }
for (let i = 0; i < N; i++) { const e = parseAN(anGame(), "2026-12-20T19:00:00Z"); if (e) { props(`action-network #${i}`, e.books); n += Object.keys(e.books).length; } }
// the generator really did feed bad prices in, and a good book set still got through
check(`property run saw bad prices (${injected}) and ${n} books`, injected > 500 && n > 1000, { injected, n });

// hand-worked: each bad price on its own is dropped by the parser, the other side's market survives
const ev = (p) => ({ id: "x", sport_key: "k", commence_time: "t", home_team: "H", away_team: "A", bookmakers: [{ key: "dk", title: "DK", markets: [{ key: "h2h", outcomes: [{ name: "H", price: p }, { name: "A", price: 110 }] }, { key: "totals", outcomes: [{ name: "Over", price: -110, point: 5.5 }, { name: "Under", price: -110, point: 5.5 }] }] }] });
for (const p of BAD) { const b = parseEvent(ev(p)).books.dk; check(`a ${p} moneyline price is dropped, the total stays`, b && !b.ml && b.tot.line === 5.5, b); }
check("a real pair is kept", parseEvent(ev(-120)).books.dk.ml.home === -120);
console.log(`oddsprop: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
