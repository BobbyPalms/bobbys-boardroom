// Kalshi price log: every game the tracker logs is matched to its Kalshi markets every run, and the prices are kept
// (data/kalshi/prices/<SPORT>/<YYYY-MM>.json) from the first time Kalshi lists the game until it starts. The last
// snapshot before the start is Kalshi's closing price. data/kalshi/now.json holds the latest snapshot of every game that
// hasn't started, which the engine reads as one of its techniques (the exchange's price).
// Prices are in dollars per $1 contract (0.01-0.99): bid = what a seller gets, ask = what a buyer pays.
import { seriesFor, findGameEvent, dollars } from "./kalshi.js";

export const KALSHI_SOCCER_LEAGUES = ["eng.1", "esp.1", "ger.1", "ita.1", "fra.1", "usa.1", "mex.1", "uefa.champions", "uefa.europa", "fifa.friendly"];
export const LOG_SPORTS = ["NBA", "NFL", "CFB", "CBB", "CBBW", "NHL", "MLB", "WNBA", "Soccer"];
const r2 = v => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
const px = v => { const x = dollars(v); return x != null && x > 0 && x < 1 ? r2(x) : null; };
const suffix = t => String(t || "").split("-").pop().replace(/\d+$/, "").toUpperCase();
const live = m => !m.status || m.status === "active" || m.status === "open";

// every Kalshi series that carries a sport's games, spreads and totals
export function logSeries(sport, league) {
  const lgs = sport === "Soccer" ? (league ? [league] : KALSHI_SOCCER_LEAGUES) : [null];
  const out = [];
  for (const lg of lgs) for (const mk of ["ml", "spread", "total"]) { const s = seriesFor(sport, lg, mk); if (s && !out.includes(s)) out.push(s); }
  return out;
}
// /markets rows (any order, any number of series) -> { series: [{ event_ticker, markets }] }, the shape findGameEvent reads
export function groupMarkets(markets) {
  const bySeries = {}, ev = {};
  for (const m of markets || []) {
    if (!m || !m.ticker || !m.event_ticker) continue;
    const series = m.series_ticker || String(m.event_ticker).split("-")[0];
    const e = ev[m.event_ticker] || (ev[m.event_ticker] = { event_ticker: m.event_ticker, series_ticker: series, markets: [] });
    e.markets.push(m);
    if (!bySeries[series]) bySeries[series] = [];
    if (e.markets.length === 1) bySeries[series].push(e);
  }
  return bySeries;
}
// a tracked game (or a slate record) -> the leg shape the Kalshi matcher reads
export function legOf(g) {
  const t = x => ({ abbr: x?.abbr || "", name: x?.name || "", full: x?.full || x?.name || "" });
  return { sport: g.sport, league: g.league || null, date: g.date || `${g.day}T17:00:00Z`, away: t(g.away), home: t(g.home) };
}
const quote = m => (m ? [px(m.yes_bid_dollars), px(m.yes_ask_dollars)] : null);
// one game's Kalshi prices right now, or null when Kalshi doesn't list it
export function snapGame(g, bySeries) {
  const leg = legOf(g);
  const lgs = g.sport === "Soccer" ? (g.league ? [g.league] : KALSHI_SOCCER_LEAGUES) : [null];
  let hit = null, lgHit = null;
  for (const lg of lgs) {
    const s = seriesFor(g.sport, lg, "ml"); if (!s || !bySeries[s]) continue;
    const f = findGameEvent(bySeries[s], { ...leg, league: lg });
    if (f && (!hit || f.score > hit.score)) { hit = f; lgHit = lg; }
  }
  if (!hit) return null;
  // the draw: the matcher knows a market titled "Tie"; Kalshi also lists it by a TIE ticker or as the event's third market
  const others = (hit.e.markets || []).filter(m => m.ticker !== hit.home.ticker && m.ticker !== hit.away.ticker);
  const tie = hit.tie || others.find(m => suffix(m.ticker) === "TIE" || /\b(tie|draw)\b/i.test(m.yes_sub_title || "")) || (others.length === 1 && g.sport === "Soccer" ? others[0] : null);
  const snap = { code: hit.code, event: hit.e.event_ticker, t: { home: hit.home.ticker, away: hit.away.ticker, tie: tie?.ticker || null },
    ml: { home: quote(hit.home), away: quote(hit.away), tie: tie ? quote(tie) : null }, spr: { home: [], away: [] }, tot: [], ...(g.sport === "Soccer" ? { draw: true } : {}) };
  const sameGame = ser => (bySeries[ser] || []).find(e => String(e.event_ticker).split("-")[1] === hit.code);
  const hs = suffix(hit.home.ticker), as = suffix(hit.away.ticker);
  const spr = sameGame(seriesFor(g.sport, lgHit, "spread"));
  for (const m of (spr?.markets || []).filter(live)) {
    const k = dollars(m.floor_strike); if (k == null) continue;
    const side = suffix(m.ticker) === hs ? "home" : suffix(m.ticker) === as ? "away" : null;
    if (side) snap.spr[side].push([k, px(m.yes_bid_dollars), px(m.yes_ask_dollars)]);
  }
  const tot = sameGame(seriesFor(g.sport, lgHit, "total"));
  for (const m of (tot?.markets || []).filter(live)) { const k = dollars(m.floor_strike); if (k != null) snap.tot.push([k, px(m.yes_bid_dollars), px(m.yes_ask_dollars)]); }
  snap.spr.home.sort((a, b) => a[0] - b[0]); snap.spr.away.sort((a, b) => a[0] - b[0]); snap.tot.sort((a, b) => a[0] - b[0]);
  if (!snap.ml.home && !snap.ml.away) return null;
  return snap;
}
// the middle of the bid and ask (or whichever side is there)
export const mid = q => (!q ? null : q[0] != null && q[1] != null ? (q[0] + q[1]) / 2 : q[1] ?? q[0] ?? null);
// Kalshi's win chances for a game, with the overround taken out: { h, a, d }
export function kalshiProbs(snap) {
  if (!snap) return null;
  const h = mid(snap.ml.home), a = mid(snap.ml.away), d = snap.ml.tie ? mid(snap.ml.tie) : 0;
  if (h == null || a == null) return null;
  if (snap.draw && !(d > 0)) return null;                     // a three-way game without the draw price can't be read
  const z = h + a + (d || 0);
  return z > 0 ? { h: h / z, a: a / z, d: (d || 0) / z } : null;
}
// the line where Kalshi's market sits closest to 50/50 (its implied spread or total), from a ladder of [strike, bid, ask]
export function impliedLine(ladder) {
  const pts = (ladder || []).map(([k, b, a]) => [k, mid([b, a])]).filter(([, p]) => p != null);
  if (!pts.length) return null;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [k1, p1] = pts[i], [k2, p2] = pts[i + 1];
    if ((p1 - 0.5) * (p2 - 0.5) <= 0 && p1 !== p2) return k1 + (k2 - k1) * (p1 - 0.5) / (p1 - p2);
  }
  return null;
}
// a game's Kalshi implied margin (home minus away) from both teams' "wins by over N" ladders
export function impliedMargin(snap) {
  if (!snap) return null;
  const h = impliedLine(snap.spr.home), a = impliedLine(snap.spr.away);
  if (h != null && a == null) return h;
  if (a != null && h == null) return -a;
  return null;                                               // the favourite's ladder is the one that crosses 50%
}

// ---------- the log ----------
// log: { games: { key: { sport, day, code, event, first, last, n, hist } } }. first / last are whole snapshots with
// their time; hist keeps [time, home mid, away mid, tie mid] whenever the moneyline moved (up to 200 points).
export const HIST_MAX = 200;
export function logSnap(log, key, g, snap, at) {
  if (!snap) return false;
  const L = log.games || (log.games = {});
  const row = L[key] || (L[key] = { sport: g.sport, day: g.day, code: snap.code, event: snap.event, first: { at, ...snap }, n: 0, hist: [] });
  row.last = { at, ...snap }; row.n++; row.code = snap.code; row.event = snap.event;
  const pt = [at, r2(mid(snap.ml.home)), r2(mid(snap.ml.away)), snap.ml.tie ? r2(mid(snap.ml.tie)) : null];
  const prev = row.hist[row.hist.length - 1];
  if (!prev || prev[1] !== pt[1] || prev[2] !== pt[2] || prev[3] !== pt[3]) { row.hist.push(pt); if (row.hist.length > HIST_MAX) row.hist.splice(1, 1); }
  return true;
}
// a tracked record -> its Kalshi file (by sport and month of the game)
export const logFile = (sport, day) => `${sport}/${String(day).slice(0, 7)}.json`;
