// ─── the Practice tab's data (Dec 13) ─────────────────────────────────────────────────────────────────────────
// Everything the engine is practicing, in one place: every v7 practice pick (the price taken, the book, the gap it
// was taken at, the closing line and the result), every live practice edge, each market's progress toward the 50-bet
// closing-line proof, and the graded injury-news alerts. Built by scripts/track.mjs into data/practice.json, then
// bundled into the /api function (scripts/build.mjs -> lib/practice-data.js), which serves it only to the people
// allowed to see the tab. It is never copied to the public data folder.

const MAX_GAP = 0.10;   // V7.maxGap: a bigger gap was a bad listing (see odds.js saneBooks), kept out of the proof
const abbrOf = (g, side) => (side === "home" ? g.home?.abbr || g.home?.name : g.away?.abbr || g.away?.name) || side;
export function betName(g, e) {
  if (e.market === "TOT") return `${e.side === "over" ? "Over" : "Under"} ${e.line}`;
  if (e.side === "draw") return "Draw";
  if (e.market === "SPR") return `${abbrOf(g, e.side)} ${e.line > 0 ? "+" : ""}${e.line}`;
  return `${abbrOf(g, e.side)} ML`;
}
const r3 = x => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null);
const r2 = x => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
const MK = ["ML", "SPR", "TOT"];

// games: tracker records by key; learned: data/learned.json; news: data/news/alerts-log.json
export function compilePractice(games, { learned = {}, news = {}, now = Date.now(), days = 60 } = {}) {
  const cut = now - days * 864e5, picks = [], live = [];
  for (const g of Object.values(games || {})) {
    if (!g || !g.sport) continue;
    const game = { sport: g.sport, key: g.key, day: g.day, time: g.time || "", away: g.away?.abbr || g.away?.name || "", home: g.home?.abbr || g.home?.name || "", awayName: g.away?.name || "", homeName: g.home?.name || "",
      score: g.result ? [g.result.as, g.result.hs] : null };
    for (const e of g.entries || []) {
      if (!(e.v === 7 && e.practice) || !(e.at >= cut)) continue;
      const pl = (g.plays || []).find(p => p.key === e.key);
      picks.push({ ...game, at: e.at, bet: betName(g, e), market: e.market, side: e.side, line: e.line ?? null, odds: e.odds, book: e.book || (e.venue === "kalshi" ? "Kalshi" : null),
        gap: r3(e.ev), stake: e.stake ?? null, model: r3(pl?.mp), closeFair: r3(e.pc), clv: r3(e.clv), res: e.res || null, u: r2(e.u),
        status: e.res ? "graded" : g.result ? "closed" : "pending", suspect: Number.isFinite(e.ev) && e.ev > MAX_GAP });
    }
    for (const e of g.livePrac || []) {
      if (!(e.at >= cut)) continue;
      live.push({ ...game, at: e.at, bet: betName(g, e), market: e.market, side: e.side, line: e.line ?? null, odds: e.odds ?? null, ask: e.ask ?? null, model: r3(e.wc), edge: e.edge ?? null,
        clock: e.clock || "", period: e.period ?? null, at_score: e.score || null, res: e.res || null, u: r2(e.u) });
    }
  }
  picks.sort((a, b) => b.at - a.at); live.sort((a, b) => b.at - a.at);

  // per sport: the closing-line proof per market (suspect entries left out, as learnFrom does), the practice record,
  // and live practice
  const sports = {};
  const S = sp => (sports[sp] = sports[sp] || { sport: sp, proof: Object.fromEntries(MK.map(m => [m, { n: 0, clv: null, beat: null, need: 50 }])), rec: { n: 0, w: 0, l: 0, p: 0, units: 0, pending: 0, suspect: 0 }, live: { n: 0, w: 0, l: 0, units: 0, pending: 0 } });
  const acc = {};
  for (const p of picks) {
    const s = S(p.sport);
    if (p.suspect) { s.rec.suspect++; continue; }
    if (!p.res) { s.rec.pending++; } else { s.rec.n++; if (p.res === "W") s.rec.w++; else if (p.res === "L") s.rec.l++; else s.rec.p++; s.rec.units += p.u || 0; }
    if (p.clv != null) { const k = `${p.sport}|${p.market}`; (acc[k] = acc[k] || []).push(p.clv); }
  }
  for (const [k, xs] of Object.entries(acc)) {
    const [sp, m] = k.split("|"), q = S(sp).proof[m];
    q.n = xs.length; q.clv = r3(xs.reduce((t, x) => t + x, 0) / xs.length); q.beat = r3(xs.filter(x => x > 0).length / xs.length); q.need = Math.max(0, 50 - xs.length);
    q.proven = xs.length >= 50 && q.clv >= 0;
  }
  // the engine's own count (learned.json) for comparison: it counts official v7 bets too (none so far)
  for (const [sp, L] of Object.entries(learned?.sports || {})) if (L?.clv7?.all?.n) for (const m of MK) { const q = S(sp).proof[m]; if (L.clv7[m]?.n != null) q.engine = { n: L.clv7[m].n, clv: L.clv7[m].mean ?? null }; }
  for (const x of live) { const s = S(x.sport).live; if (!x.res) s.pending++; else { s.n++; if (x.res === "W") s.w++; else if (x.res === "L") s.l++; s.units += x.u || 0; } }
  for (const s of Object.values(sports)) { s.rec.units = r2(s.rec.units); s.live.units = r2(s.live.units); }

  // injury-news alerts: each one logged once and graded like a practice pick (alerts.js gradeNews)
  const nw = Object.values(news || {}).filter(e => e && e.seen && Date.parse(e.seen) >= cut)
    .map(e => ({ sport: e.sport, key: e.key, day: e.day, time: e.time || "", team: e.team, player: e.player, pos: e.pos || "", from: e.from, to: e.to, bet: e.bet, price: e.price ?? null, venue: e.venue || null,
      fairAt: e.fairAt ?? null, closeFair: e.closeFair ?? null, unmoved: e.unmoved ?? null, clv: r3(e.clv), res: e.res || null, u: r2(e.u), seen: e.seen }))
    .sort((a, b) => Date.parse(b.seen) - Date.parse(a.seen)).slice(0, 150);

  const tot = Object.values(sports).reduce((t, s) => ({ n: t.n + s.rec.n, w: t.w + s.rec.w, l: t.l + s.rec.l, units: t.units + s.rec.units, pending: t.pending + s.rec.pending, live: t.live + s.live.n, liveUnits: t.liveUnits + s.live.units }), { n: 0, w: 0, l: 0, units: 0, pending: 0, live: 0, liveUnits: 0 });
  tot.units = r2(tot.units); tot.liveUnits = r2(tot.liveUnits);
  return { updated: new Date(now).toISOString(), days, total: tot, sports: Object.values(sports).sort((a, b) => a.sport.localeCompare(b.sport)), picks, live: live.slice(0, 600), news: nw };
}
