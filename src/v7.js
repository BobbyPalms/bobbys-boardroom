// The one home of the v7 gate (Dec 20): thresholds, the sharp-book set, the price gap of an entry, suspects, the
// one-side-per-market rule and the closing-line proof a market needs before its picks turn official. The site, the
// tracker, the price alerts and the Practice tab all read it, so they cannot drift apart.
import { cleanSettings } from "./settings.js";

// Live settings: the defaults until applySettings() gets /data/settings.json (site) or data/settings.json (tracker).
export const V7 = cleanSettings();
export function applySettings(raw) { return Object.assign(V7, cleanSettings(raw)); }
export const bookFreshMs = () => V7.bookFreshMin * 60e3;

// the sharp books a fair price may stand on with fewer books (V7.minBooksSharp)
export const V7_SHARP = new Set(["pinnacle", "circasports"]);
export const enoughBooks = (n, sharp) => n >= V7.minBooks || (n >= V7.minBooksSharp && (sharp || []).some(k => V7_SHARP.has(k)));

// the price gap of an entry at log time: new entries carry `mev`; older ones only the model's blended `ev`
export const gapOf = e => e?.mev ?? e?.ev;
// a gap over V7.maxGap was a bad listing, never a real pick: left out of every count (decided at log time, never from the close)
export const isSuspect = e => !!e && e.v === 7 && Number.isFinite(gapOf(e)) && gapOf(e) > V7.maxGap;

// One side per market per game: the later of two v7 entries on opposite sides of a market priced a stale number.
// A suspect never counts, so it doesn't block the other side.
const real = entries => [...(entries || [])].filter(e => e.v === 7 && !isSuspect(e)).sort((a, b) => (a.at || 0) - (b.at || 0));
export function dupsOf(entries) {
  const first = {}, out = new Set();
  for (const e of real(entries)) { if (first[e.market] == null) first[e.market] = e.side; else if (first[e.market] !== e.side) out.add(e); }
  return out;
}
// would logging `e` put the other side of a market already logged on the record?
export const opposesLogged = (entries, e) => e.v === 7 && real(entries).some(x => x.market === e.market && x.side !== e.side);

// Both sides of one market over the fair price by the gap band at once can't both be real (one price is stale): the
// markets (ML, SPR, TOT) where that happens in `bets`; gap(b) reads each bet's gap.
export function twoWayMarkets(bets, gap = b => b.mev) {
  const by = {};
  for (const b of bets) if (gap(b) >= V7.minGap && gap(b) <= V7.maxGap) (by[b.market] = by[b.market] || new Set()).add(b.side);
  return new Set(Object.keys(by).filter(m => by[m].size > 1));
}

// The entries that count toward the closing-line proof: v7, not a bad listing, not the later side of a market, and
// never priced at Kalshi (display only: the proof is about the books).
export function proofEntries(entries) {
  const d = dupsOf(entries);
  return (entries || []).filter(e => e.v === 7 && !isSuspect(e) && !d.has(e) && e.venue !== "kalshi");
}

// proven = enough bets, mean CLV >= 0, and the one-sided 95% lower bound of the mean above zero
const mk = (n, mean, sd) => {
  const lo95 = n >= 2 && Number.isFinite(sd) ? mean - 1.645 * sd / Math.sqrt(n) : null;
  return { n, mean, sd: n >= 2 ? sd : null, lo95, proven: n >= V7.clvMin && n >= 2 && mean >= 0 && lo95 != null && lo95 > 0 };
};
export function proofOf(entries) {
  const xs = (entries || []).map(e => e.clv).filter(Number.isFinite), n = xs.length;
  if (!n) return mk(0, null, null);
  const mean = xs.reduce((a, x) => a + x, 0) / n;
  return mk(n, mean, n >= 2 ? Math.sqrt(xs.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1)) : null);
}
// the same verdict from a stored summary (learned.json clv7[market]: n, mean, and sd or se), under today's settings
export const provenOf = c => !!c && mk(c.n, c.mean, c.sd ?? (c.se != null ? c.se * Math.sqrt(c.n) : null)).proven;

// aliases kept for older callers: alerts.js V7_ALERT reads the live settings
export const V7_ALERT = { get minGap() { return V7.minGap; }, get maxGap() { return V7.maxGap; }, get floor() { return V7.mlFloor; }, get minBooks() { return V7.minBooks; }, get minBooksSharp() { return V7.minBooksSharp; }, sharp: [...V7_SHARP] };
