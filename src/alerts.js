// PRICE ALERTS: the two fastest edges there are, checked every data run (about every 5 minutes).
//  1. Stale prices: Kalshi's ask (fee included) below the sharp books' fair chance. The sharp books (Pinnacle first)
//     react to news and money first; an exchange price that hasn't caught up is worth more than it costs.
//  2. News before prices: a key player's injury status flips (ESPN's league injury reports) and Kalshi's price on that
//     team's next game hasn't moved since. The edge lives in the minutes before the market reacts.
// Both are alerts, not picks: they say where the price is behind the information, and how far.

const BAD = { out: 3, "injured reserve": 3, suspension: 3, "out for season": 3, doubtful: 2, questionable: 1, "day-to-day": 1, probable: 0, active: 0 };
export const severity = s => { const k = String(s || "").toLowerCase().trim(); if (!k || k === "removed") return 0; for (const [w, v] of Object.entries(BAD)) if (k.includes(w)) return v; return 1; };

// ESPN's league injury report (site API .../injuries) -> one row per player
export function parseInjuries(j) {
  const out = [];
  for (const t of j?.injuries || []) for (const it of t.injuries || []) {
    const a = it.athlete || {}, href = (a.links || []).find(l => /\/id\/\d+/.test(l.href || ""))?.href || "", pid = (href.match(/\/id\/(\d+)/) || [])[1] || String(it.id || a.displayName || "");
    out.push({ pid, name: a.displayName || "", pos: a.position?.abbreviation || "", teamId: String(t.id || a.team?.id || ""), team: t.displayName || a.team?.displayName || "", abbr: a.team?.abbreviation || "",
      status: it.status || it.type?.description || "", date: it.date || null, note: it.shortComment || "" });
  }
  return out;
}
// what changed since the last report: a player added, removed (back), or moved by two or more steps of severity
// (questionable -> out counts; out -> doubtful doesn't)
// ESPN's league report lists at most 25 players a team (newest first; the NFL fills every team), so a player dropping
// off the bottom of a full list hasn't recovered: his last status is kept, and only a team whose list isn't full can
// show a player coming off the report.
export const REPORT_CAP = 25;
export function diffInjuries(prev, rows, at, cap = REPORT_CAP) {
  const cur = {}, flips = [], perTeam = {};
  for (const r of rows) { cur[r.pid] = [r.status, r.abbr, r.name, r.pos, r.teamId, r.team]; perTeam[r.teamId] = (perTeam[r.teamId] || 0) + 1; }
  const full = tid => (perTeam[tid] || 0) >= cap;
  if (!prev) return { snap: cur, flips };
  for (const [pid, p] of Object.entries(prev)) if (!cur[pid] && full(p[4])) cur[pid] = p;   // fell off a full list: keep it
  for (const r of rows) {
    const was = prev[r.pid]?.[0] || "", from = severity(was), to = severity(r.status);
    if (Math.abs(to - from) >= 2) flips.push({ pid: r.pid, name: r.name, pos: r.pos, abbr: r.abbr, teamId: r.teamId, team: r.team, from: was || "not on the report", to: r.status, at, reported: r.date, note: r.note });
  }
  for (const [pid, p] of Object.entries(prev)) if (!rows.some(r => r.pid === pid) && !full(p[4]) && severity(p[0]) >= 2) flips.push({ pid, name: p[2], pos: p[3], abbr: p[1], teamId: p[4], team: p[5], from: p[0], to: "off the report (available)", at, reported: null, note: "" });
  return { snap: cur, flips };
}

// Kalshi's cost of one side, fee included (7% x p x (1 - p) per contract)
export const kalshiCost = ask => (ask > 0 && ask < 1 ? ask + 0.07 * ask * (1 - ask) : null);
// one game: Kalshi's moneyline asks against the sharp fair chances -> the sides where Kalshi is cheaper than fair by at
// least `min` (default 1.5 points)
export function staleSides(snap, fair, min = 0.015) {
  if (!snap?.ml || !fair) return [];
  const out = [];
  for (const [side, f] of [["home", fair.home], ["away", fair.away], ["tie", fair.draw]]) {
    const q = snap.ml[side], ask = q?.[1], cost = kalshiCost(ask);
    if (cost == null || !Number.isFinite(f)) continue;
    const edge = f - cost;
    if (edge >= min) out.push({ side: side === "tie" ? "draw" : side, ask, cost: Math.round(cost * 1000) / 1000, fair: Math.round(f * 1000) / 1000, edge: Math.round(edge * 1000) / 1000, ev: Math.round((f / cost - 1) * 1000) / 1000 });
  }
  return out;
}
// Kalshi's mid for a side at a moment, from the logged history ([at, homeMid, awayMid, tieMid], oldest first)
export function midAt(hist, side, t) {
  const i = side === "home" ? 1 : side === "away" ? 2 : 3;
  let v = null;
  for (const h of hist || []) { if (Date.parse(h[0]) <= t) v = h[i]; else break; }
  return v;
}
// a flip against the team's next game on Kalshi: its price when the report changed and now; "unmoved" when it has
// moved less than `min` (2 cents) since
export function newsCheck(flip, row, side, now = Date.now(), min = 0.02) {
  const t = Date.parse(flip.reported || flip.at) || Date.parse(flip.at), hist = row?.hist || [];
  const before = midAt(hist, side, t), last = hist.length ? hist[hist.length - 1][side === "home" ? 1 : 2] : null;
  if (before == null || last == null) return null;
  const move = Math.round((last - before) * 100) / 100;
  return { before, now: last, move, unmoved: Math.abs(move) < min, mins: Math.round((now - t) / 60e3) };
}

// ─── v7 price alerts (2026-12-13) ──────────────────────────────────────────────────────────────────────────────
// The old alert needed a sharp book (Pinnacle, Circa, CRIS) in the fair price, and the free books feed almost never has
// one, so it never fired. Now it uses the engine's own v7 standard: a fair price from 6+ fresh books (or 4+ with Pinnacle
// or Circa), and Kalshi's ask with its fee at least 2% under it in expected return, on a moneyline side the market gives
// 30%+, or a spread or total at the fair line where Kalshi lists that exact line.
export const V7_ALERT = { minGap: 0.02, maxGap: 0.10, floor: 0.30, minBooks: 6, minBooksSharp: 4, sharp: ["pinnacle", "circasports"] };
const enough = (n, sharp) => n >= V7_ALERT.minBooks || (n >= V7_ALERT.minBooksSharp && (sharp || []).some(k => V7_ALERT.sharp.includes(k)));
// Kalshi's ask for one bet ({market: ML|SPR|TOT, side, line}) from a game snapshot (same reading as the page's kalshiAsk)
export function kalshiBetAsk(snap, b) {
  if (!snap) return null;
  if (b.market === "ML") { const q = snap.ml?.[b.side === "draw" ? "tie" : b.side]; return q ? q[1] : null; }
  const at = (ladder, k) => (ladder || []).find(x => Math.abs(x[0] - k) < 1e-9);
  if (b.market === "TOT") { const r = at(snap.tot, b.line); if (!r) return null; return b.side === "over" ? r[2] : r[1] != null ? +(1 - r[1]).toFixed(2) : null; }
  if (b.market === "SPR") { const k = Math.abs(b.line), fav = b.line < 0 ? b.side : b.side === "home" ? "away" : "home", r = at(snap.spr?.[fav], k); if (!r) return null; return b.line < 0 ? r[2] : r[1] != null ? +(1 - r[1]).toFixed(2) : null; }
  return null;
}
// every v7 price gap at Kalshi for one game: c = consensus() of the fresh books
export function kalshiGaps(snap, c) {
  const F = c?.fair; if (!snap || !F) return [];
  const out = [], push = (b, p, n) => {
    const ask = kalshiBetAsk(snap, b), cost = kalshiCost(ask);
    if (cost == null || !(p > 0) || !(ask > 0.02 && ask < 0.98)) return;
    const ev = p / cost - 1;
    if (ev >= V7_ALERT.minGap && ev <= V7_ALERT.maxGap) out.push({ ...b, ask, cost: Math.round(cost * 1000) / 1000, fair: Math.round(p * 1000) / 1000, edge: Math.round((p - cost) * 1000) / 1000, ev: Math.round(ev * 1000) / 1000, books: n });
  };
  if (F.ml && enough(F.ml.n, c.sharp)) for (const s of ["home", "away", "draw"]) if (F.ml[s] >= V7_ALERT.floor) push({ market: "ML", side: s, line: null }, F.ml[s], F.ml.n);
  if (F.sp && enough(F.sp.n, c.sharp)) { const L = F.sp.line; push({ market: "SPR", side: "away", line: L }, 1 - F.sp.home, F.sp.n); push({ market: "SPR", side: "home", line: -L }, F.sp.home, F.sp.n); }
  if (F.tot && enough(F.tot.n, c.sharp)) { push({ market: "TOT", side: "over", line: F.tot.line }, F.tot.over, F.tot.n); push({ market: "TOT", side: "under", line: F.tot.line }, 1 - F.tot.over, F.tot.n); }
  return out;
}

// ─── Dec 13: watch the books ─────────────────────────────────────────────────────────────────────────────────────
// The goal is beating the sportsbooks; Kalshi is one more place to bet (and where friends watch and tail). So a price
// alert is any bet whose best price, at any fresh book or on Kalshi (fee in), beats the books' fair price by 2%+: the
// same price gap a v7 pick is made from. c = consensus() of the fresh books; snap = the game's Kalshi snapshot (or null).
const amDec = a => (a > 0 ? 1 + a / 100 : 1 + 100 / -a);
export function bookGaps(c, snap = null, titles = {}) {
  const F = c?.fair, B = c?.best || {}; if (!F) return [];
  const out = [];
  const one = (b, p, n, best) => {
    if (!(p > 0)) return;
    const cands = [];
    if (best?.price != null) cands.push({ venue: titles[best.book] || best.book, price: best.price, ev: p * amDec(best.price) - 1 });
    const ask = snap ? kalshiBetAsk(snap, b) : null, cost = kalshiCost(ask);
    if (cost != null && ask > 0.02 && ask < 0.98) { const d = 1 / cost; cands.push({ venue: "Kalshi", price: d >= 2 ? Math.round((d - 1) * 100) : Math.round(-100 / (d - 1)), ask, ev: p / cost - 1 }); }
    const top = cands.sort((x, y) => y.ev - x.ev)[0];
    // over 10% is a bad listing, not value (see odds.js saneBooks): never an alert
    if (top && top.ev >= V7_ALERT.minGap && top.ev <= V7_ALERT.maxGap) out.push({ ...b, venue: top.venue, price: top.price, ...(top.ask != null ? { ask: top.ask } : {}), fair: Math.round(p * 1000) / 1000, ev: Math.round(top.ev * 1000) / 1000, books: n });
  };
  if (F.ml && enough(F.ml.n, c.sharp)) for (const [s, k] of [["home", "homeML"], ["away", "awayML"], ["draw", "drawML"]]) if (F.ml[s] >= V7_ALERT.floor) one({ market: "ML", side: s, line: null }, F.ml[s], F.ml.n, B[k]);
  if (F.sp && enough(F.sp.n, c.sharp) && B.line === F.sp.line) { one({ market: "SPR", side: "away", line: F.sp.line }, 1 - F.sp.home, F.sp.n, B.awaySpread); one({ market: "SPR", side: "home", line: -F.sp.line }, F.sp.home, F.sp.n, B.homeSpread); }
  if (F.tot && enough(F.tot.n, c.sharp) && B.total === F.tot.line) { one({ market: "TOT", side: "over", line: F.tot.line }, F.tot.over, F.tot.n, B.over); one({ market: "TOT", side: "under", line: F.tot.line }, 1 - F.tot.over, F.tot.n, B.under); }
  return out;
}

// ─── news alerts, graded (Dec 13) ───────────────────────────────────────────────────────────────────────────────
// Every run showed ~56 "key" injury changes, half "not priced in", with nothing to say whether that meant anything. So
// each news alert is now logged once and graded like a practice pick: did the BOOKS' fair price move the way the news
// points (a key player out makes his team less likely to win), and what did betting the side the news favours, at the
// best book price when the alert showed, do on the closing line and on the result. Off the ticker until it has proven
// itself (50 graded, closing-line value >= 0).
// the books' fair chance for one side at a moment, from the odds file's history ([at, home, away, draw], oldest first)
export function fairAt(hist, side, t) {
  const i = side === "home" ? 1 : side === "away" ? 2 : 3;
  let v = null;
  for (const h of hist || []) { if (Date.parse(h[0]) <= t) v = h[i]; else break; }
  return v;
}
// a flip against the books: the team's fair chance when we saw it and now; "unmoved" when it has moved under 1.5 points
export function newsBooks(flip, game, side, now = Date.now(), min = 0.015) {
  const t = Date.parse(flip.at), hist = game?.hist || [];
  const before = fairAt(hist, side, t), last = hist.length ? hist[hist.length - 1][side === "home" ? 1 : 2] : null;
  if (before == null || last == null) return null;
  const move = Math.round((last - before) * 1000) / 1000;
  return { before, now: last, move, unmoved: Math.abs(move) < min, mins: Math.round((now - t) / 60e3), src: "books" };
}
// worse news for the team -> the bet the news favours is the other side's moneyline
export const newsSide = (flip, side) => (severity(flip.to) > severity(flip.from) ? (side === "home" ? "away" : "home") : side);
// grade one logged news alert once its game is final: { res, u (1 unit at the logged price), clv (vs the books' closing fair) }
export function gradeNews(e, result, closeFair) {
  if (!result || e.price == null) return null;
  const { as, hs } = result, d = e.bet === "home" ? hs - as : as - hs;
  const res = d > 0 ? "W" : d < 0 ? "L" : e.sport === "Soccer" ? "L" : "P";
  const u = res === "W" ? amDec(e.price) - 1 : res === "L" ? -1 : 0;
  const clv = closeFair > 0 ? Math.round((closeFair * amDec(e.price) - 1) * 1000) / 1000 : null;
  return { res, u: Math.round(u * 100) / 100, clv };
}
export function newsStats(log) {
  const g = Object.values(log || {}).filter(e => e.res), w = g.filter(e => e.clv != null);
  const mean = w.length ? w.reduce((t, e) => t + e.clv, 0) / w.length : null;
  const moved = g.filter(e => e.closeFair != null && e.fairAt != null), way = moved.filter(e => (e.closeFair - e.fairAt) > 0.005);
  const part = f => { const x = g.filter(f), xw = x.filter(e => e.clv != null); return { n: x.length, units: Math.round(x.reduce((t, e) => t + (e.u || 0), 0) * 100) / 100, clv: xw.length ? Math.round(xw.reduce((t, e) => t + e.clv, 0) / xw.length * 1000) / 1000 : null }; };
  return { n: g.length, units: Math.round(g.reduce((t, e) => t + (e.u || 0), 0) * 100) / 100, clv: mean == null ? null : Math.round(mean * 1000) / 1000,
    movedWay: moved.length ? Math.round(way.length / moved.length * 100) : null, unmoved: part(e => e.unmoved), moved: part(e => !e.unmoved), proven: g.length >= 50 && mean != null && mean >= 0 };
}
