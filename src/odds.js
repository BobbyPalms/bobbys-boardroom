// SPORTSBOOK ODDS from The Odds API (the-odds-api.com, v4): every US sportsbook's moneyline, spread and total for each
// game, matched to ESPN's games. The key lives only in the GitHub secret ODDS_API_KEY (the data job reads it from the
// environment; it is never written to a file, a log or the site).
//   /v4/sports                         free: which sports are in season
//   /v4/sports/{key}/events            free: the games on the board (skips a sport with nothing coming)
//   /v4/sports/{key}/odds              3 credits a call (h2h + spreads + totals, US books)
// Calls are paced to the plan: the credits left (x-requests-remaining) are spread over the days left in the month,
// soonest games first. The consensus of the books (median line, median price) becomes the market the engine reads;
// ESPN's single book stays as the fallback and keeps its opening lines for line movement.

export const ODDS_API = "https://api.the-odds-api.com/v4";
export const ODDS_KEYS = {
  NFL: ["americanfootball_nfl"], CFB: ["americanfootball_ncaaf"], NBA: ["basketball_nba"], WNBA: ["basketball_wnba"],
  CBB: ["basketball_ncaab"], CBBW: ["basketball_wncaab"], NHL: ["icehockey_nhl"], MLB: ["baseball_mlb"],
  Soccer: ["soccer_epl", "soccer_spain_la_liga", "soccer_germany_bundesliga", "soccer_italy_serie_a", "soccer_france_ligue_one", "soccer_usa_mls", "soccer_mexico_ligamx", "soccer_uefa_champs_league", "soccer_uefa_europa_league"],
};
export const CREDITS_PER_CALL = 3;                         // markets (3) x regions (us)
export const sportsUrl = () => `${ODDS_API}/sports`;
export const eventsUrl = key => `${ODDS_API}/sports/${key}/events?dateFormat=iso`;
export const oddsUrl = key => `${ODDS_API}/sports/${key}/odds?regions=us&markets=h2h,spreads,totals&oddsFormat=american&dateFormat=iso`;
// the key goes in a header, never in a URL (so it can't end up in a log line)
export const oddsHeaders = apiKey => ({ "x-api-key": apiKey, Accept: "application/json", "Accept-Encoding": "gzip" });

const med = xs => { const a = xs.filter(Number.isFinite).sort((x, y) => x - y); if (!a.length) return null; const k = a.length >> 1; return a.length % 2 ? a[k] : (a[k - 1] + a[k]) / 2; };
export const amToProb = a => (a > 0 ? 100 / (a + 100) : -a / (-a + 100));
export const probToAm = p => (p >= 0.5 ? -Math.round(100 * p / (1 - p)) : Math.round(100 * (1 - p) / p));
const amToDec = a => (a > 0 ? 1 + a / 100 : 1 + 100 / -a);

// one Odds API event -> { oid, t, home, away, books: { key: { title, ml: { home, away, draw }, sp: { home: [pt, price], away: [pt, price] }, tot: { line, over, under } } } }
export function parseEvent(ev) {
  const books = {};
  for (const b of ev?.bookmakers || []) {
    const o = { title: b.title || b.key };
    for (const mk of b.markets || []) {
      const by = nm => (mk.outcomes || []).find(x => x.name === nm);
      if (mk.key === "h2h") { const h = by(ev.home_team), a = by(ev.away_team), d = by("Draw"); if (h && a) o.ml = { home: h.price, away: a.price, ...(d ? { draw: d.price } : {}) }; }
      if (mk.key === "spreads") { const h = by(ev.home_team), a = by(ev.away_team); if (h && a && Number.isFinite(h.point)) o.sp = { home: [h.point, h.price], away: [a.point, a.price] }; }
      if (mk.key === "totals") { const ov = by("Over"), un = by("Under"); if (ov && un && Number.isFinite(ov.point)) o.tot = { line: ov.point, over: ov.price, under: un.price }; }
    }
    if (o.ml || o.sp || o.tot) books[b.key] = o;
  }
  return { oid: ev.id, key: ev.sport_key, t: ev.commence_time, home: ev.home_team, away: ev.away_team, books };
}

// the books together: the median line and the median price at it (the market the engine reads), and the best price
// on each side with the book offering it
export function consensus(books) {
  const B = Object.entries(books || {});
  if (!B.length) return null;
  const ml = B.filter(([, b]) => b.ml), sp = B.filter(([, b]) => b.sp), tot = B.filter(([, b]) => b.tot);
  const out = { n: B.length };
  if (ml.length) {
    const side = s => { const ps = ml.map(([, b]) => b.ml[s]).filter(Number.isFinite); return ps.length ? probToAm(med(ps.map(amToProb))) : null; };
    out.homeML = side("home"); out.awayML = side("away");
    if (ml.some(([, b]) => Number.isFinite(b.ml.draw))) out.drawML = side("draw");
  }
  if (sp.length) {
    const line = med(sp.map(([, b]) => b.sp.away[0])), at = sp.filter(([, b]) => b.sp.away[0] === line), use = at.length ? at : sp;
    const snap = Math.round(line * 2) / 2;
    out.awaySpread = at.length ? line : snap;
    out.awaySpreadOdds = probToAm(med(use.map(([, b]) => amToProb(b.sp.away[1]))));
    out.homeSpreadOdds = probToAm(med(use.map(([, b]) => amToProb(b.sp.home[1]))));
  }
  if (tot.length) {
    const line = med(tot.map(([, b]) => b.tot.line)), at = tot.filter(([, b]) => b.tot.line === line), use = at.length ? at : tot;
    out.total = at.length ? line : Math.round(line * 2) / 2;
    out.overOdds = probToAm(med(use.map(([, b]) => amToProb(b.tot.over))));
    out.underOdds = probToAm(med(use.map(([, b]) => amToProb(b.tot.under))));
  }
  // best price per side (moneylines; spreads and totals at the consensus line)
  const best = {};
  const top = (list, get) => { let w = null; for (const [k, b] of list) { const v = get(b); if (Number.isFinite(v) && (!w || amToDec(v) > amToDec(w.price))) w = { price: v, book: b.title || k }; } return w; };
  if (ml.length) { best.homeML = top(ml, b => b.ml.home); best.awayML = top(ml, b => b.ml.away); if (out.drawML != null) best.drawML = top(ml, b => b.ml.draw); }
  if (sp.length) { const at = sp.filter(([, b]) => b.sp.away[0] === out.awaySpread); best.awaySpread = top(at, b => b.sp.away[1]); best.homeSpread = top(at, b => b.sp.home[1]); }
  if (tot.length) { const at = tot.filter(([, b]) => b.tot.line === out.total); best.over = top(at, b => b.tot.over); best.under = top(at, b => b.tot.under); }
  out.best = best;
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
export function matchEvents(events, games) {
  const out = {}, used = new Set();
  for (const g of games) {
    let best = null;
    for (const e of events) {
      if (used.has(e.oid)) continue;
      const dt = Math.abs(Date.parse(e.t) - Date.parse(g.date));
      if (!(dt <= 3 * 3600e3)) continue;
      const same = Math.min(nameScore(e.home, g.home?.name), nameScore(e.away, g.away?.name)), swap = Math.min(nameScore(e.home, g.away?.name), nameScore(e.away, g.home?.name));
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
