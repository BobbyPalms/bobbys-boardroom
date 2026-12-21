// ─── the Practice tab's data (Dec 13) ─────────────────────────────────────────────────────────────────────────
// Everything the engine is practicing, in one place: every v7 practice pick (the price taken, the book, the gap it
// was taken at, the closing line and the result), every live practice edge, each market's progress toward the 50-bet
// closing-line proof, and the graded injury-news alerts. Built by scripts/track.mjs into data/practice.json, then
// bundled into the /api function (scripts/build.mjs -> lib/practice-data.js), which serves it only to the people
// allowed to see the tab. It is never copied to the public data folder.

import { legFromRow, gradeLeg } from "./bets.js";
import { V7, gapOf, isSuspect, dupsOf, proofEntries, proofOf } from "./v7.js";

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
    // Dec 16: the later of two entries on opposite sides of one market (one price was stale): flagged, not counted
    const dup = dupsOf(g.entries);
    for (const e of g.entries || []) {
      if (!(e.v === 7 && e.practice) || !(e.at >= cut)) continue;
      if (isSuspect(e)) continue;      // a bad listing (gap over V7.maxGap) was never a real pick: left out everywhere
      const pl = (g.plays || []).find(p => p.key === e.key);
      picks.push({ ...game, at: e.at, bet: betName(g, e), market: e.market, side: e.side, line: e.line ?? null, odds: e.odds, book: e.book || (e.venue === "kalshi" ? "Kalshi" : null),
        gap: r3(gapOf(e)), stake: e.stake ?? null, model: r3(pl?.mp), closeFair: r3(e.pc), clv: r3(e.clv), res: e.res || null, u: r2(e.u),
        status: e.res ? "graded" : g.result ? "closed" : "pending", ...(dup.has(e) ? { twoSided: true } : {}) });
    }
    for (const e of g.livePrac || []) {
      if (!(e.at >= cut)) continue;
      // Dec 14: live edges are measured against the books' live prices (src "books"); the earlier ones, against Kalshi,
      // stay listed but don't count
      live.push({ ...game, at: e.at, bet: betName(g, e), market: e.market, side: e.side, line: e.line ?? null, odds: e.odds ?? null, ask: e.ask ?? null, book: e.book || null, fair: r3(e.fair), old: e.src !== "books", model: r3(e.wc), edge: e.edge ?? null,
        clock: e.clock || "", period: e.period ?? null, at_score: e.score || null, res: e.res || null, u: r2(e.u) });
    }
  }
  picks.sort((a, b) => b.at - a.at); live.sort((a, b) => b.at - a.at);

  // per sport: the closing-line proof per market (suspect entries left out, as learnFrom does), the practice record,
  // and live practice
  const sports = {};
  const S = sp => (sports[sp] = sports[sp] || { sport: sp, proof: Object.fromEntries(MK.map(m => [m, { n: 0, clv: null, beat: null, need: V7.clvMin }])), rec: { n: 0, w: 0, l: 0, p: 0, units: 0, pending: 0, twoSided: 0 }, live: { n: 0, w: 0, l: 0, units: 0, pending: 0 } });
  const acc = {};
  for (const p of picks) {
    const s = S(p.sport);
    if (p.twoSided) { s.rec.twoSided++; continue; }                // listed, but out of the record and the proof
    if (!p.res) { s.rec.pending++; } else { s.rec.n++; if (p.res === "W") s.rec.w++; else if (p.res === "L") s.rec.l++; else s.rec.p++; s.rec.units += p.u || 0; }
  }
  // the closing-line proof is the gate's own, all time (no 60-day window): v7 entries, official and practice, never a bad
  // listing, the later side of a market or a Kalshi price (v7.js proofEntries / proofOf)
  for (const g of Object.values(games || {})) {
    if (!g?.sport) continue;
    for (const m of MK) {
      const es = proofEntries(g.entries).filter(e => e.market === m && Number.isFinite(e.clv)); if (!es.length) continue;
      (acc[`${g.sport}|${m}`] = acc[`${g.sport}|${m}`] || []).push(...es);
    }
  }
  for (const [k, es] of Object.entries(acc)) {
    const [sp, m] = k.split("|"), q = S(sp).proof[m], pr = proofOf(es);
    Object.assign(q, { n: pr.n, clv: r3(pr.mean), beat: r3(es.filter(e => e.clv > 0).length / pr.n), need: Math.max(0, V7.clvMin - pr.n), lo95: r3(pr.lo95), proven: pr.proven });
  }
  // the engine's own count (learned.json) beside it: the same rule, so n matches unless the file is older than the records
  for (const [sp, L] of Object.entries(learned?.sports || {})) if (L?.clv7?.all?.n) for (const m of MK) { const q = S(sp).proof[m]; if (L.clv7[m]?.n != null) q.engine = { n: L.clv7[m].n, clv: L.clv7[m].mean ?? null }; }
  for (const x of live) { const s = S(x.sport).live; if (x.old) continue; if (!x.res) s.pending++; else { s.n++; if (x.res === "W") s.w++; else if (x.res === "L") s.l++; s.units += x.u || 0; } }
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

// ─── live practice (Dec 13): the practice picks themselves, followed through their games ─────────────────────────
// Each pick still to be graded is found on today's board (the live-board rows the bet slip uses), so the tab can show
// it upcoming, live (and whether it's winning right now) or final, and so anyone can tail it onto a tracked slip.
const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const etDayOf = d => { try { return new Date(d).toLocaleDateString("en-CA", { timeZone: "America/New_York" }); } catch (_) { return ""; } };
const sameTeam = (x, abbr, name) => !!x && ((abbr && norm(x.abbr) === norm(abbr)) || (name && [x.full, x.name].some(n => n && norm(n) === norm(name))));
// p: a practice pick (compilePractice's picks); rows: live-board rows { sport, id, date, state, detail, away, home }
export function practiceRow(p, rows) {
  const c = (rows || []).filter(r => r.sport === p.sport && sameTeam(r.away, p.away, p.awayName) && sameTeam(r.home, p.home, p.homeName));
  return c.find(r => etDayOf(r.date) === p.day) || null;
}
// the pick as a slip leg on that game (the same market, side and line the engine took)
export function practiceLeg(p, row) {
  if (!row) return null;
  const market = p.side === "draw" ? "draw" : { ML: "ml", SPR: "spread", TOT: "total" }[p.market];
  return market ? legFromRow(row, { market, side: p.side, line: p.line }) : null;
}
// where the pick stands: "pre" (tail-able), "in" with how it would grade if it ended now, "post" (waiting on grading)
export function practiceNow(p, row) {
  if (!row) return { state: "off" };
  const leg = practiceLeg(p, row);
  const out = { state: row.state, leg, detail: row.detail || "", date: row.date, score: row.state === "pre" ? null : [row.away?.score, row.home?.score] };
  if (row.state !== "pre" && leg) out.now = gradeLeg(leg, { ...row, state: "post", detail: "" });
  return out;
}
