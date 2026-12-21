// SPORTSBOOK ODDS from The Odds API (the-odds-api.com, v4): every US sportsbook's moneyline, spread and total for each
// game, matched to ESPN's games. The key lives only in the GitHub secret ODDS_API_KEY (the data job reads it from the
// environment; it is never written to a file, a log or the site).
//   /v4/sports                         free: which sports are in season
//   /v4/sports/{key}/events            free: the games on the board (skips a sport with nothing coming)
//   /v4/sports/{key}/odds              3 credits a call (h2h + spreads + totals, US books)
// Calls are paced to the plan: the credits left (x-requests-remaining) are spread over the days left in the month,
// soonest games first.
// Sharp-weighted fair price: every book's price has its margin taken out (power method) and the books are averaged with
// the sharp ones counting most (Pinnacle, then Circa, then BetOnline), because sharp books take big bets and move to
// the truth fastest; the retail books (DraftKings, FanDuel, BetMGM...) are the prices to bet into. The fair line is the
// sharpest book's line. The price to bet at is the best one on offer among books whose price is fresh.

import { V7, bookFreshMs } from "./v7.js";
export const ODDS_API = "https://api.the-odds-api.com/v4";
export const ODDS_KEYS = {
  NFL: ["americanfootball_nfl"], CFB: ["americanfootball_ncaaf"], NBA: ["basketball_nba"], WNBA: ["basketball_wnba"],
  CBB: ["basketball_ncaab"], CBBW: ["basketball_wncaab"], NHL: ["icehockey_nhl"], MLB: ["baseball_mlb"],
  // Tennis (Dec 14): no Odds API key (its tennis keys are per tournament); its books come from Action Network alone
  Tennis: [],
  Soccer: ["soccer_epl", "soccer_spain_la_liga", "soccer_germany_bundesliga", "soccer_italy_serie_a", "soccer_france_ligue_one", "soccer_usa_mls", "soccer_mexico_ligamx", "soccer_uefa_champs_league", "soccer_uefa_europa_league"],
};
// v7 (2026-12-12): the free plan can't keep ten books fresh (each sport came round about every 3 days), so The Odds API
// now pulls Pinnacle's moneyline alone (1 credit a call, so each sport comes round about 3x as often) and the US books,
// spreads and totals come free from Action Network every run (below).
export const CREDITS_PER_CALL = 1;                         // markets (h2h) x one book
export const sportsUrl = () => `${ODDS_API}/sports`;
export const eventsUrl = key => `${ODDS_API}/sports/${key}/events?dateFormat=iso`;
// ten books (= one region's cost, 3 credits a call): the three sharp anchors and seven retail books. Pinnacle is in the
// EU region; Circa, Caesars and Fanatics only come with a paid plan (they're simply absent on the free one).
export const BOOKS = ["pinnacle", "circasports", "betonlineag", "draftkings", "fanduel", "betmgm", "williamhill_us", "espnbet", "betrivers", "fanatics"];
export const SHARP = { pinnacle: 5, circasports: 3, betonlineag: 2, cris: 2 };   // weight of each sharp book; every other book counts 1
export const bookWeight = k => SHARP[k] || 1;
export const oddsUrl = (key, markets = ["h2h"]) => `${ODDS_API}/sports/${key}/odds?bookmakers=pinnacle&markets=${markets.join(",")}&oddsFormat=american&dateFormat=iso`;
export const oddsUrlAll = key => `${ODDS_API}/sports/${key}/odds?bookmakers=${BOOKS.join(",")}&markets=h2h,spreads,totals&oddsFormat=american&dateFormat=iso`;
// the key goes in a header, never in a URL (so it can't end up in a log line)
export const oddsHeaders = apiKey => ({ "x-api-key": apiKey, Accept: "application/json", "Accept-Encoding": "gzip" });

import { amToDec, amToProb, validAm } from "./bets.js";
const med = xs => { const a = xs.filter(Number.isFinite).sort((x, y) => x - y); if (!a.length) return null; const k = a.length >> 1; return a.length % 2 ? a[k] : (a[k - 1] + a[k]) / 2; };
export { amToProb };
export const probToAm = p => (p >= 0.5 ? -Math.round(100 * p / (1 - p)) : Math.round(100 * (1 - p) / p));

// one Odds API event -> { oid, t, home, away, books: { key: { title, ml: { home, away, draw }, sp: { home: [pt, price], away: [pt, price] }, tot: { line, over, under } } } }
export function parseEvent(ev) {
  const books = {};
  for (const b of ev?.bookmakers || []) {
    const o = { title: b.title || b.key };
    const ups = (b.markets || []).map(mk => Date.parse(mk.last_update || "")).filter(Number.isFinite);
    const u = ups.length ? Math.max(...ups) : Date.parse(b.last_update || "");
    if (Number.isFinite(u)) o.u = new Date(u).toISOString();
    for (const mk of b.markets || []) {
      const by = nm => (mk.outcomes || []).find(x => x.name === nm);
      if (mk.key === "h2h") { const h = by(ev.home_team), a = by(ev.away_team), d = by("Draw"); if (h && a && validAm(h.price) && validAm(a.price) && (!d || validAm(d.price))) o.ml = { home: h.price, away: a.price, ...(d ? { draw: d.price } : {}) }; }
      if (mk.key === "spreads") { const h = by(ev.home_team), a = by(ev.away_team); if (h && a && Number.isFinite(h.point) && validAm(h.price) && validAm(a.price)) o.sp = { home: [h.point, h.price], away: [a.point, a.price] }; }
      if (mk.key === "totals") { const ov = by("Over"), un = by("Under"); if (ov && un && Number.isFinite(ov.point) && validAm(ov.price) && validAm(un.price)) o.tot = { line: ov.point, over: ov.price, under: un.price }; }
    }
    if (o.ml || o.sp || o.tot) books[b.key] = o;
  }
  return { oid: ev.id, key: ev.sport_key, t: ev.commence_time, home: ev.home_team, away: ev.away_team, books };
}

// margin-free chances from one book's prices (power method; the same one the engine uses)
export function devig(odds) {
  const q = odds.map(o => amToProb(o)).map(v => Math.min(1, Math.max(1e-6, v)));
  if (q.length < 2) return q;
  let lo = 0.5, hi = 4;
  for (let i = 0; i < 60; i++) { const k = (lo + hi) / 2, t = q.reduce((a, v) => a + v ** k, 0); if (t > 1) lo = k; else hi = k; }
  const k = (lo + hi) / 2, p = q.map(v => v ** k), z = p.reduce((a, v) => a + v, 0) || 1;
  return p.map(v => v / z);
}
// a weighted median (each value counted by its book's weight)
const wmed = pairs => { const a = pairs.filter(([v]) => Number.isFinite(v)).sort((x, y) => x[0] - y[0]); const W = a.reduce((t, [, w]) => t + w, 0); let c = 0; for (const [v, w] of a) { c += w; if (c >= W / 2) return v; } return null; };
// fresh: pulled (at) or, for older records, last changed (u) within maxAge
const fresh = (b, now, maxAge) => !maxAge || ((b.at || b.u) && now - Date.parse(b.at || b.u) <= maxAge);
export const freshBooks = (books, maxAge, now = Date.now()) => Object.fromEntries(Object.entries(books || {}).filter(([, b]) => fresh(b, now, maxAge)));

// ─── bad listings (Dec 13) ───────────────────────────────────────────────────────────────────────────────────
// One book's price far off every other book's is a bad listing, not value: BetMGM posted some NHL moneylines with the
// sides backward (-135/+115 while nine books had +110/-130), and a stale or in-play price can sit beside fresh ones.
// Taken as the "best price", those read as 15-200% gaps and fed fake practice picks and fake closing-line value.
// So before the books are put together, each book's market is checked against the median of the OTHER books (2+ of
// them): its no-vig chance more than 8 points off (moneyline) or 10 points off at the same line (spread, total), or its
// line far from theirs (a spread with the sign flipped, a total from another game), and that market of that book is
// left out. The book's other markets stay. Real disagreements between books are a few points; these are 10-40.
export const SANE = { ml: 0.08, line: 0.10, spLine: 3.5, spLineRel: 0.25, totLine: 1.5, totLineRel: 0.06 };
export function saneBooks(books) {
  const E = Object.entries(books || {}), dropped = [];
  if (E.length < 3) return { books: books || {}, dropped };
  const others = (k, get) => E.filter(([j, b]) => j !== k && get(b) != null).map(([, b]) => get(b));
  const mlP = b => { const m = b.ml; if (!m || !Number.isFinite(m.home) || !Number.isFinite(m.away)) return null; const three = Number.isFinite(m.draw); return devig(three ? [m.home, m.away, m.draw] : [m.home, m.away]); };
  const spOk = b => b.sp && Number.isFinite(b.sp.away?.[0]) && Number.isFinite(b.sp.away?.[1]) && Number.isFinite(b.sp.home?.[1]);
  const totOk = b => b.tot && Number.isFinite(b.tot.line) && Number.isFinite(b.tot.over) && Number.isFinite(b.tot.under);
  const out = {};
  for (const [k, b] of E) {
    const nb = { ...b };
    const p = mlP(b);
    if (p) {
      const o = others(k, mlP).filter(q => q.length === p.length);
      if (o.length >= 2 && p.some((v, i) => Math.abs(v - med(o.map(q => q[i]))) > SANE.ml)) { delete nb.ml; dropped.push({ book: k, market: "ml" }); }
    }
    if (spOk(b)) {
      const L = b.sp.away[0], lines = others(k, x => (spOk(x) ? x.sp.away[0] : null));
      if (lines.length >= 2) {
        const Lm = med(lines), same = E.filter(([j, x]) => j !== k && spOk(x) && x.sp.away[0] === L).map(([, x]) => devig([x.sp.away[1], x.sp.home[1]])[0]);
        if (Math.abs(L - Lm) > Math.max(SANE.spLine, SANE.spLineRel * Math.abs(Lm)) || (same.length >= 2 && Math.abs(devig([b.sp.away[1], b.sp.home[1]])[0] - med(same)) > SANE.line)) { delete nb.sp; dropped.push({ book: k, market: "sp" }); }
      }
    }
    if (totOk(b)) {
      const L = b.tot.line, lines = others(k, x => (totOk(x) ? x.tot.line : null));
      if (lines.length >= 2) {
        const Lm = med(lines), same = E.filter(([j, x]) => j !== k && totOk(x) && x.tot.line === L).map(([, x]) => devig([x.tot.over, x.tot.under])[0]);
        if (Math.abs(L - Lm) > Math.max(SANE.totLine, SANE.totLineRel * Lm) || (same.length >= 2 && Math.abs(devig([b.tot.over, b.tot.under])[0] - med(same)) > SANE.line)) { delete nb.tot; dropped.push({ book: k, market: "tot" }); }
      }
    }
    out[k] = nb;
  }
  return { books: out, dropped };
}

// ─── trusted prices (Dec 16) ──────────────────────────────────────────────────────────────────────────────────
// A price gap is only worth taking at a price that is really there. Two things make a price that isn't: a book that has
// not moved while the market did (the feeds give no per-book update time, so a slow book's old price looks as fresh as
// the rest), and a smaller book's line that is off the market as a whole. v7 had logged both sides of the same game
// (Longwood +195 at Parx and Elon -155 at bet365 add to 94.7%: betting both wins whatever happens), which only stale
// prices can do. So, when a side's best price is picked (opts.trust), a book's price is skipped when:
//  1. PRICE AGE: the book has not changed that price since a time when the books' fair chance for that side was 1.5+
//     points higher than now (b.chg: when each book's price last changed, stamped by the data job on every pull; the
//     game's fair-price history: opts.hist). The market moved away from the side and the book did not follow.
//  2. A SMALLER BOOK, UNCONFIRMED: a book outside the major market makers (MAJOR) counts only when a major book also
//     prices that side 1%+ over the books' fair (the market is really loose there), or the book's own two-way line agrees
//     with the books' fair within 1.5 points (only its margin is lower on this side, not its whole line shifted).
// The best price then falls back to the next book on that side that passes; out.skipped says what was passed over.
export const MAJOR = new Set(["draftkings", "fanduel", "betmgm", "williamhill_us", "bet365", "pinnacle", "circasports"]);
export const TRUST = { staleMove: 0.015, confirmGap: 0.01, lineAgree: 0.015 };
// the books' fair chance for one side at a moment, from the game's history ([at, home, away, draw?], oldest first)
const histAt = (hist, t, side) => { if (!hist?.length || !t) return null; const ms = Date.parse(t); let h = null; for (const e of hist) { if (Date.parse(e[0]) <= ms) h = e; else break; } h = h || hist[0]; const v = side === "home" ? h[1] : side === "away" ? h[2] : h[3]; return Number.isFinite(v) ? v : null; };
export function priceTrust(k, b, market, side, F, majorsBest, hist) {
  const fairS = market === "ml" ? F?.ml?.[side] : market === "sp" ? (F?.sp ? (side === "home" ? F.sp.home : 1 - F.sp.home) : null) : (F?.tot ? (side === "over" ? F.tot.over : 1 - F.tot.over) : null);
  if (!(fairS > 0)) return null;
  // 1. price age (moneylines: the fair-price history is kept for them)
  if (market === "ml" && b.chg?.ml) { const then = histAt(hist, b.chg.ml, side); if (then != null && then - fairS >= TRUST.staleMove) return `hasn't moved since the fair chance was ${(then * 100).toFixed(1)}% (now ${(fairS * 100).toFixed(1)}%)`; }
  if (MAJOR.has(k)) return null;
  // 2. a smaller book: confirmed by a major, or its own line agrees with the market
  if (majorsBest != null && fairS * amToDec(majorsBest) - 1 >= TRUST.confirmGap) return null;
  const own = market === "ml" ? (Number.isFinite(b.ml.home) && Number.isFinite(b.ml.away) ? (Number.isFinite(b.ml.draw) ? devig([b.ml.home, b.ml.away, b.ml.draw]) : devig([b.ml.home, b.ml.away])) : null)
    : market === "sp" ? devig([b.sp.home[1], b.sp.away[1]]) : devig([b.tot.over, b.tot.under]);
  if (!own) return "a smaller book's price no major book confirms";
  const ownS = market === "ml" ? own[side === "home" ? 0 : side === "away" ? 1 : 2] : market === "sp" ? own[side === "home" ? 0 : 1] : own[side === "over" ? 0 : 1];
  return Math.abs(ownS - fairS) <= TRUST.lineAgree ? null : `a smaller book's line ${(Math.abs(ownS - fairS) * 100).toFixed(1)} points off the market that no major book confirms`;
}

// the books together. fair: margin-free chances, sharp books weighted most, at the sharp line (fair.src names the
// sharpest book in it). The consensus prices (median line, median price) are kept for display; best: the best price on
// each side among fresh books, with the book offering it. Bad listings are left out first (saneBooks; out.dropped).
export function consensus(books, { now = Date.now(), maxAge = 0, trust = false, hist = null } = {}) {
  const S = saneBooks(books);
  const B = Object.entries(S.books);
  if (!B.length) return null;
  const ml = B.filter(([, b]) => b.ml), sp = B.filter(([, b]) => b.sp), tot = B.filter(([, b]) => b.tot);
  const out = { n: B.length, sharp: B.filter(([k]) => SHARP[k]).map(([k]) => k), ...(S.dropped.length ? { dropped: S.dropped } : {}) };
  const fair = {};
  const top = list => list.reduce((w, x) => (!w || bookWeight(x[0]) > bookWeight(w[0]) ? x : w), null);
  if (ml.length) {
    const side = s => { const ps = ml.map(([, b]) => b.ml[s]).filter(Number.isFinite); return ps.length ? probToAm(med(ps.map(amToProb))) : null; };
    out.homeML = side("home"); out.awayML = side("away");
    const three = ml.some(([, b]) => Number.isFinite(b.ml.draw));
    if (three) out.drawML = side("draw");
    const use = ml.filter(([, b]) => Number.isFinite(b.ml.home) && Number.isFinite(b.ml.away) && (!three || Number.isFinite(b.ml.draw)));
    if (use.length) {
      let W = 0; const acc = [0, 0, 0];
      for (const [k, b] of use) { const f = devig(three ? [b.ml.home, b.ml.away, b.ml.draw] : [b.ml.home, b.ml.away]), w = bookWeight(k); W += w; f.forEach((v, i) => { acc[i] += w * v; }); }
      const z = acc.reduce((a, v) => a + v, 0) || 1;
      fair.ml = { home: acc[0] / z, away: acc[1] / z, ...(three ? { draw: acc[2] / z } : {}), src: top(use)[0], n: use.length };
    }
  }
  if (sp.length) {
    const line = med(sp.map(([, b]) => b.sp.away[0])), at = sp.filter(([, b]) => b.sp.away[0] === line), use = at.length ? at : sp;
    out.awaySpread = at.length ? line : Math.round(line * 2) / 2;
    out.awaySpreadOdds = probToAm(med(use.map(([, b]) => amToProb(b.sp.away[1]))));
    out.homeSpreadOdds = probToAm(med(use.map(([, b]) => amToProb(b.sp.home[1]))));
    // the fair line is the sharpest book's (or the weighted median); the chance at it from every book quoting it
    const lead = top(sp), sl = SHARP[lead[0]] ? lead[1].sp.away[0] : wmed(sp.map(([k, b]) => [b.sp.away[0], bookWeight(k)]));
    const on = sp.filter(([, b]) => b.sp.away[0] === sl);
    if (on.length) { let W = 0, a = 0; for (const [k, b] of on) { const w = bookWeight(k); W += w; a += w * devig([b.sp.home[1], b.sp.away[1]])[0]; } fair.sp = { line: sl, home: a / W, src: top(on)[0], n: on.length }; }
  }
  if (tot.length) {
    const line = med(tot.map(([, b]) => b.tot.line)), at = tot.filter(([, b]) => b.tot.line === line), use = at.length ? at : tot;
    out.total = at.length ? line : Math.round(line * 2) / 2;
    out.overOdds = probToAm(med(use.map(([, b]) => amToProb(b.tot.over))));
    out.underOdds = probToAm(med(use.map(([, b]) => amToProb(b.tot.under))));
    const lead = top(tot), tl = SHARP[lead[0]] ? lead[1].tot.line : wmed(tot.map(([k, b]) => [b.tot.line, bookWeight(k)]));
    const on = tot.filter(([, b]) => b.tot.line === tl);
    if (on.length) { let W = 0, a = 0; for (const [k, b] of on) { const w = bookWeight(k); W += w; a += w * devig([b.tot.over, b.tot.under])[0]; } fair.tot = { line: tl, over: a / W, src: top(on)[0], n: on.length }; }
  }
  if (Object.keys(fair).length) out.fair = fair;
  // best price per side among fresh books (moneylines; spreads and totals at the fair line, else the consensus line)
  const best = {};
  // with opts.trust, prices that fail priceTrust are passed over (best price first) and listed in out.skipped
  const skipped = [];
  const pick = (list, get, market, side) => {
    const cand = list.filter(([, b]) => fresh(b, now, maxAge) && Number.isFinite(get(b))).sort((x, y) => amToDec(get(y[1])) - amToDec(get(x[1])));
    if (!trust) { const t = cand[0]; return t ? { price: get(t[1]), book: t[1].title || t[0], key: t[0] } : null; }
    const mj = cand.find(([k]) => MAJOR.has(k)), majorsBest = mj ? get(mj[1]) : null;
    for (const [k, b] of cand) {
      const why = priceTrust(k, b, market, side, fair, majorsBest, hist);
      if (!why) return { price: get(b), book: b.title || k, key: k };
      skipped.push({ market, side, book: b.title || k, key: k, price: get(b), why });
    }
    return null;
  };
  const spL = fair.sp?.line ?? out.awaySpread, toL = fair.tot?.line ?? out.total;
  if (ml.length) { best.homeML = pick(ml, b => b.ml.home, "ml", "home"); best.awayML = pick(ml, b => b.ml.away, "ml", "away"); if (out.drawML != null) best.drawML = pick(ml, b => b.ml.draw, "ml", "draw"); }
  if (sp.length) { const at = sp.filter(([, b]) => b.sp.away[0] === spL); best.line = spL; best.awaySpread = pick(at, b => b.sp.away[1], "sp", "away"); best.homeSpread = pick(at, b => b.sp.home[1], "sp", "home"); }
  if (tot.length) { const at = tot.filter(([, b]) => b.tot.line === toL); best.total = toL; best.over = pick(at, b => b.tot.over, "tot", "over"); best.under = pick(at, b => b.tot.under, "tot", "under"); }
  out.best = best;
  if (skipped.length) out.skipped = skipped;
  return out;
}

// team names: "Oklahoma State Cowboys" (Odds API) vs ESPN's display name; scored by shared words
const words = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9 ]/g, " ").replace(/\b(fc|cf|sc|afc|the|de|club)\b/g, " ").split(/\s+/).filter(Boolean);
export function nameScore(a, b) {
  const A = words(a), Bw = words(b);
  if (!A.length || !Bw.length) return 0;
  if (A.join(" ") === Bw.join(" ")) return 1;
  const sa = new Set(A), shared = Bw.filter(w => sa.has(w)).length;
  return shared / Math.max(A.length, Bw.length);
}
// match Odds API events to ESPN games ({ id, date, home: { name }, away: { name } }): both teams named alike (either
// way round, for neutral sites) and starting within 3 hours of each other
// opts.strict (tennis): both surnames must match too, since first names repeat across a draw ("Alexander Zverev" and
// "Alexander Bublik" share half their words)
const surnameOf = s => { const w = words(s); return w[w.length - 1] || ""; };
export function matchEvents(events, games, opts = {}) {
  const out = {}, used = new Set();
  const sc = (x, y) => (opts.strict && surnameOf(x) !== surnameOf(y) ? 0 : nameScore(x, y));
  for (const g of games) {
    let best = null;
    for (const e of events) {
      if (used.has(e.oid)) continue;
      const dt = Math.abs(Date.parse(e.t) - Date.parse(g.date));
      if (!(dt <= 3 * 3600e3)) continue;
      const same = Math.min(sc(e.home, g.home?.name), sc(e.away, g.away?.name)), swap = Math.min(sc(e.home, g.away?.name), sc(e.away, g.home?.name));
      const s = Math.max(same, swap);
      if (s >= 0.5 && (!best || s > best.s || (s === best.s && dt < best.dt))) best = { e, s, dt, swapped: swap > same };
    }
    if (best) { used.add(best.e.oid); out[g.id] = best; }
  }
  return out;
}
// an event as stored for the page (flipped to ESPN's home/away when the books list the teams the other way round)
export function storeEvent(e, swapped) {
  const flip = o => {
    if (!swapped) return o;
    const r = { ...o };
    if (o.ml) r.ml = { home: o.ml.away, away: o.ml.home, ...(o.ml.draw != null ? { draw: o.ml.draw } : {}) };
    if (o.sp) r.sp = { home: o.sp.away, away: o.sp.home };
    return r;
  };
  const books = Object.fromEntries(Object.entries(e.books).map(([k, b]) => [k, flip(b)]));
  return { oid: e.oid, t: e.t, books, cons: consensus(books) };
}

// how often each sport may be pulled: the credits left spread over the days left (a small reserve kept), shared by
// the sports with games coming, soonest first; never more often than every 10 minutes
export function pace({ remaining, now = Date.now(), resetAt = null, nKeys, reserve = 30 }) {
  if (!Number.isFinite(remaining) || nKeys < 1) return { minutes: 60, callsPerDay: null };
  const end = resetAt ? Date.parse(resetAt) : Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth() + 1, 1);
  const days = Math.max(0.25, (end - now) / 864e5), calls = Math.max(0, (remaining - reserve) / CREDITS_PER_CALL);
  const perDay = calls / days;
  if (perDay <= 0) return { minutes: Infinity, callsPerDay: 0 };
  return { minutes: Math.max(10, Math.round(24 * 60 * nKeys / perDay)), callsPerDay: Math.round(perDay * 10) / 10 };
}

// ─── Action Network (free, no key): ~20 US sportsbooks' moneyline, spread and total for every game ───────────────
// api.actionnetwork.com/web/v2/scoreboard/{league}?bookIds=...&periods=event&date=YYYYMMDD. A game's markets are keyed by
// book id; each book lists moneyline (home / away / draw), spread and total outcomes. The same book in several states
// (DraftKings NJ and NC, FanDuel NY and NJ...) counts once, and the aggregates (Consensus, SIConsensus) are not books.
// "Open" (id 30) is the opening line. Prices carry no update time, so each one is stamped with when it was pulled.
export const AN_LEAGUE = { NFL: ["nfl"], CFB: ["ncaaf", "division=FBS"], NBA: ["nba"], WNBA: ["wnba"], CBB: ["ncaab", "division=D1"], CBBW: ["ncaaw", "division=D1"], NHL: ["nhl"], MLB: ["mlb"], Soccer: ["soccer"], Tennis: ["tennis"] };
export const AN_BOOKS = {
  68: ["draftkings", "DraftKings"], 3118: ["draftkings", "DraftKings"], 69: ["fanduel", "FanDuel"], 1006: ["fanduel", "FanDuel"],
  71: ["betrivers", "BetRivers"], 972: ["betrivers", "BetRivers"], 13: ["williamhill_us", "Caesars"], 49: ["williamhill_us", "Caesars"], 123: ["williamhill_us", "Caesars"], 1005: ["williamhill_us", "Caesars"],
  79: ["bet365", "bet365"], 24: ["bet365", "bet365"], 75: ["betmgm", "BetMGM"], 2988: ["fanatics", "Fanatics"], 247: ["unibet", "Unibet"], 74: ["parx", "Parx"],
  1903: ["ballybet", "Bally Bet"], 78: ["circasports", "Circa"], 5: ["cris", "CRIS"], 16: ["heritage", "Heritage"],
};
export const AN_OPEN = 30;
export const AN_KEYS = new Set(Object.values(AN_BOOKS).map(([k]) => k));
const AN_IDS = [...Object.keys(AN_BOOKS), AN_OPEN].join(",");
export const anBooksUrl = (sport, yyyymmdd) => { const c = AN_LEAGUE[sport]; return c ? `https://api.actionnetwork.com/web/v2/scoreboard/${c[0]}?bookIds=${AN_IDS}&periods=event${yyyymmdd ? `&date=${yyyymmdd}` : ""}${c[1] ? "&" + c[1] : ""}` : null; };
// one book's outcomes -> { ml, sp, tot } in the Odds API shape (null when a market is missing or not posted)
// live (Dec 14): the books' in-game prices, flagged is_live. Only "normal" ones: a live "opener" is the first in-game
// line, not the current one.
function anBook(ev, live = false) {
  const ok = o => o && validAm(o.odds) && (live ? o.is_live === true && o.line_status === "normal" : !o.is_live && (!o.line_status || o.line_status === "normal"));
  const by = (list, side) => (list || []).find(o => o.side === side && ok(o));
  const o = {};
  const h = by(ev.moneyline, "home"), a = by(ev.moneyline, "away"), d = by(ev.moneyline, "draw");
  if (h && a) o.ml = { home: h.odds, away: a.odds, ...(d ? { draw: d.odds } : {}) };
  const sh = by(ev.spread, "home"), sa = by(ev.spread, "away");
  if (sh && sa && Number.isFinite(sh.value) && Number.isFinite(sa.value) && Math.abs(sh.value + sa.value) < 1e-9) o.sp = { home: [sh.value, sh.odds], away: [sa.value, sa.odds] };
  const ov = by(ev.total, "over"), un = by(ev.total, "under");
  if (ov && un && Number.isFinite(ov.value) && ov.value === un.value) o.tot = { line: ov.value, over: ov.odds, under: un.odds };
  return o.ml || o.sp || o.tot ? o : null;
}
// one Action Network game -> { oid, t, home, away, books, open } (books keyed like the Odds API's, stamped `at`)
export function parseAN(g, at = new Date().toISOString(), live = false) {
  if (!g || (live ? !/^in_?progress$/.test(g.status) : g.status !== "scheduled")) return null;
  // team sports list teams; tennis lists "competitors" (players), each marked home or away (Dec 14)
  const team = id => (g.teams || []).find(t => t.id === id), player = side => { const c = (g.competitors || []).find(x => x.side === side); return c?.player?.full_name ? { full_name: c.player.full_name } : null; };
  const H = g.competitors ? player("home") : team(g.home_team_id), A = g.competitors ? player("away") : team(g.away_team_id);
  if (!H || !A) return null;
  const books = {};
  for (const [id, m] of Object.entries(g.markets || {})) {
    const map = AN_BOOKS[id]; if (!map || books[map[0]]) continue;          // first listing of a book wins
    const b = anBook(m?.event || {}, live); if (b) books[map[0]] = { title: map[1], ...b, u: at, at, src: live ? "an-live" : "an" };
  }
  if (live) return { oid: `an${g.id}`, t: g.start_time, home: H.full_name, away: A.full_name, books };
  const op = anBook(g.markets?.[AN_OPEN]?.event || {});
  return { oid: `an${g.id}`, t: g.start_time, home: H.full_name, away: A.full_name, books, open: op ? { awaySpread: op.sp ? op.sp.away[0] : null, total: op.tot ? op.tot.line : null, homeML: op.ml?.home ?? null, awayML: op.ml?.away ?? null } : null };
}
export const parseANBoard = (j, at) => (j?.games || j?.competitions || []).map(g => parseAN(g, at)).filter(e => e && Object.keys(e.books).length);
// games in progress: each book's live price (data/odds/live/<SPORT>.json, rewritten every run)
export const parseANLiveBoard = (j, at) => (j?.games || j?.competitions || []).map(g => parseAN(g, at, true)).filter(e => e && Object.keys(e.books).length);
// one bet's live quote from the live books' consensus: the books' fair chance and the best price, at the bet's own line
// (spreads and totals only when the bet is at the books' live line). null when the books don't price it.
export function liveQuote(c, b) {
  const F = c?.fair || {}, B = c?.best || {};
  if (b.market === "ML") { const f = F.ml?.[b.side], q = B[`${b.side}ML`]; return f > 0 && q?.price != null ? { fair: f, price: q.price, book: q.book, n: F.ml.n } : null; }
  if (b.market === "SPR" && F.sp && B.line === F.sp.line) { const L = b.side === "away" ? F.sp.line : -F.sp.line; if (Math.abs((b.line ?? NaN) - L) > 0.01) return null; const f = b.side === "home" ? F.sp.home : 1 - F.sp.home, q = b.side === "home" ? B.homeSpread : B.awaySpread; return q?.price != null ? { fair: f, price: q.price, book: q.book, n: F.sp.n } : null; }
  if (b.market === "TOT" && F.tot && B.total === F.tot.line && Math.abs((b.line ?? NaN) - F.tot.line) < 0.01) { const f = b.side === "over" ? F.tot.over : 1 - F.tot.over, q = b.side === "over" ? B.over : B.under; return q?.price != null ? { fair: f, price: q.price, book: q.book, n: F.tot.n } : null; }
  return null;
}
// books from another source that are still worth keeping beside a new pull (stale ones drop after 6 hours)
export const keepOthers = (books, mine, now = Date.now()) => Object.fromEntries(Object.entries(books || {}).filter(([k, b]) => !mine.has(k) && (b.at || b.u) && now - Date.parse(b.at || b.u) < 6 * 3600e3));

// ─── v7: Pinnacle where it counts ────────────────────────────────────────────────────────────────────────────
// The free credits buy about 16 Pinnacle pulls a day, so they go to the games that need the sharpest book: a moneyline
// side whose best price beats the fresh books' fair price by the v7 gap (2%+, market chance 30%+), starting within the
// next 75 minutes. Pinnacle then counts 5x in the fair price, right before the bet would be made.
// ESPN league -> The Odds API key. Only keys The Odds API lists as active are ever pulled (oddsJob checks /sports), so a
// wrong or retired key here costs nothing.
export const SOCCER_ODDS_KEY = { "eng.1": "soccer_epl", "esp.1": "soccer_spain_la_liga", "ger.1": "soccer_germany_bundesliga", "ita.1": "soccer_italy_serie_a", "fra.1": "soccer_france_ligue_one", "usa.1": "soccer_usa_mls", "mex.1": "soccer_mexico_ligamx", "uefa.champions": "soccer_uefa_champs_league", "uefa.europa": "soccer_uefa_europa_league",
  "uefa.europa.conf": "soccer_uefa_europa_conference_league", "eng.2": "soccer_efl_champ", "eng.3": "soccer_england_league1", "eng.4": "soccer_england_league2", "eng.fa": "soccer_fa_cup", "esp.2": "soccer_spain_segunda_division", "ger.2": "soccer_germany_bundesliga2", "ita.2": "soccer_italy_serie_b", "fra.2": "soccer_france_ligue_two",
  "ned.1": "soccer_netherlands_eredivisie", "por.1": "soccer_portugal_primeira_liga", "bel.1": "soccer_belgium_first_div", "sco.1": "soccer_spl", "tur.1": "soccer_turkey_super_league", "gre.1": "soccer_greece_super_league", "aut.1": "soccer_austria_bundesliga", "sui.1": "soccer_switzerland_superleague",
  "den.1": "soccer_denmark_superliga", "nor.1": "soccer_norway_eliteserien", "swe.1": "soccer_sweden_allsvenskan", "pol.1": "soccer_poland_ekstraklasa", "irl.1": "soccer_league_of_ireland", "bra.1": "soccer_brazil_campeonato", "arg.1": "soccer_argentina_primera_division", "chi.1": "soccer_chile_campeonato",
  "conmebol.libertadores": "soccer_conmebol_copa_libertadores", "conmebol.sudamericana": "soccer_conmebol_copa_sudamericana", "ksa.1": "soccer_saudi_arabia_pro_league", "jpn.1": "soccer_japan_j_league", "kor.1": "soccer_korea_kleague1", "aus.1": "soccer_australia_aleague", "chn.1": "soccer_china_superleague" };
export const oddsKeyFor = (sport, league) => (sport === "Soccer" ? SOCCER_ODDS_KEY[league] || null : (ODDS_KEYS[sport] || [])[0] || null);
// which markets of a game have a v7-size price gap and start soon: "h2h" (moneyline), "spreads", "totals". Pinnacle's
// spreads and totals cost a credit each, so they're only pulled when that market has a gap too (pushes ignored here).
// minBooks 4: a gap against 4 or 5 books (BeSoccer's leagues) is worth a Pinnacle pull, because Pinnacle is what can
// make it a v7 price (4+ books with a sharp one count, see v7Fair)
export function gapMarketsSoon(g, { now = Date.now(), within = 75 * 60e3, maxAge = bookFreshMs(), minGap = V7.minGap, floor = V7.mlFloor, minBooks = V7.minBooksSharp } = {}) {
  const t = Date.parse(g?.t || ""); if (!(t > now && t - now <= within)) return [];
  const fb = freshBooks(g.books, maxAge, now); if (Object.keys(fb).length < minBooks) return [];
  const c = consensus(fb, { now, maxAge }), F = c?.fair || {}, B = c?.best || {}, out = [];
  const gap = (p, b) => b && p > 0 && p * amToDec(b.price) - 1 >= minGap;
  const f = F.ml;
  if (f && f.n >= minBooks && [["home", B.homeML], ["away", B.awayML], ["draw", B.drawML]].some(([s, b]) => f[s] >= floor && gap(f[s], b))) out.push("h2h");
  if (F.sp && F.sp.n >= minBooks && B.line === F.sp.line && (gap(F.sp.home, B.homeSpread) || gap(1 - F.sp.home, B.awaySpread))) out.push("spreads");
  if (F.tot && F.tot.n >= minBooks && B.total === F.tot.line && (gap(F.tot.over, B.over) || gap(1 - F.tot.over, B.under))) out.push("totals");
  return out;
}
export const mlGapSoon = (g, o) => gapMarketsSoon(g, o).includes("h2h");
