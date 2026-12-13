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
export const V7_ALERT = { minGap: 0.02, floor: 0.30, minBooks: 6, minBooksSharp: 4, sharp: ["pinnacle", "circasports"] };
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
    if (ev >= V7_ALERT.minGap) out.push({ ...b, ask, cost: Math.round(cost * 1000) / 1000, fair: Math.round(p * 1000) / 1000, edge: Math.round((p - cost) * 1000) / 1000, ev: Math.round(ev * 1000) / 1000, books: n });
  };
  if (F.ml && enough(F.ml.n, c.sharp)) for (const s of ["home", "away", "draw"]) if (F.ml[s] >= V7_ALERT.floor) push({ market: "ML", side: s, line: null }, F.ml[s], F.ml.n);
  if (F.sp && enough(F.sp.n, c.sharp)) { const L = F.sp.line; push({ market: "SPR", side: "away", line: L }, 1 - F.sp.home, F.sp.n); push({ market: "SPR", side: "home", line: -L }, F.sp.home, F.sp.n); }
  if (F.tot && enough(F.tot.n, c.sharp)) { push({ market: "TOT", side: "over", line: F.tot.line }, F.tot.over, F.tot.n); push({ market: "TOT", side: "under", line: F.tot.line }, 1 - F.tot.over, F.tot.n); }
  return out;
}
