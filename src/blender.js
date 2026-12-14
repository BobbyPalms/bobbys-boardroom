// THE BLENDER (engine v6): every technique gives its own answer for a game, the answers are pooled into one, and they
// vote on the pick. Pure functions; the page, the tracker and the tests run the same code.
//
// Techniques (each one a win probability for home / away / draw):
//   mkt    sportsbook consensus: the odds with the vig taken out by the power method
//   kal    Kalshi: the exchange's own price (mid of bid and ask), overround taken out
//   sim    the 10,000-run Monte Carlo factor engine (power ratings, form, rest, injuries, weather...), checked against
//          its exact score distribution
//   elo    margin-of-victory Elo over this season's results, seeded from last season's scoring margin
//   pyth   Pythagorean expectation: each team's points for and against -> a win rate, head to head by log5
//   sharp  the market nudged toward where the sharp money and reverse line moves point
// Pooling is geometric (log-odds for two outcomes), weights per sport. The weights are learned from graded games where
// every technique's answer was logged before the start, and a technique only earns weight when it beat the market on the
// newest games it hadn't been fitted on. Until then it still votes. [S] On this site's graded games (Nov 3-28) no
// technique beat the market's own price on games it hadn't seen, so the market starts with almost all the weight.

export const TECHS = [
  { key: "mkt", label: "Sportsbooks", what: "The books' odds with the vig taken out (power method)" },
  { key: "kal", label: "Kalshi", what: "The exchange's own price, middle of bid and ask" },
  { key: "sim", label: "10K sim", what: "10,000 simulated games from the factor engine" },
  { key: "elo", label: "Elo", what: "Margin-of-victory Elo over this season's results" },
  { key: "pyth", label: "Pythagorean", what: "Points for and against, head to head (log5)" },
  { key: "sharp", label: "Sharp money", what: "The market nudged toward the sharp side and reverse line moves" },
];
// Dec 14: Kalshi is not a voter or in the blend: the engine decides from the books alone (Kalshi is for betting and tailing)
export const VOTERS = ["sim", "elo", "pyth", "sharp"];
// starting weights (before enough logged games to learn them): the market leads, Kalshi next, the sim gets its learned
// v4/v5 blend weight (passed in), everything else votes only
export const BLEND_PRIOR = { mkt: 1, kal: 0, elo: 0, pyth: 0, sharp: 0 };
export const LEARN_BLEND_MIN = 150;

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const lg = p => { const q = clamp(p, 1e-6, 1 - 1e-6); return Math.log(q / (1 - q)); };
const sg = z => 1 / (1 + Math.exp(-z));
export const norm3 = p => { if (!p) return null; const z = (p.h || 0) + (p.a || 0) + (p.d || 0); return z > 0 ? { h: p.h / z, a: p.a / z, d: (p.d || 0) / z } : null; };

// ---------- Elo ----------
// K, home edge in Elo points, points of margin per 100 Elo, margin style, Elo per point of last season's margin
export const ELO_P = {
  NBA: [20, 70, 3.5, "pts", 28], WNBA: [20, 70, 3.5, "pts", 28], CBB: [25, 85, 4.0, "pts", 22], CBBW: [25, 85, 4.0, "pts", 22], HOOPS: [22, 80, 4.0, "pts", 22],
  NFL: [20, 48, 3.6, "pts", 25], CFB: [25, 60, 4.4, "pts", 14], GRID: [25, 60, 4.4, "pts", 14],
  NHL: [8, 30, 0.3, "goals", 120], PUCK: [8, 30, 0.3, "goals", 120], MLB: [6, 24, 0.4, "goals", 80], BASE: [6, 24, 0.4, "goals", 80],
  Soccer: [20, 60, 0.35, "goals", 90],
};
const mov = (m, ed, style) => { m = Math.abs(m); return style === "pts" ? (m + 3) ** 0.8 / (7.5 + 0.006 * ed) : m > 0 ? Math.log(m + 1) + 0.5 : 0.5; };
// league: { t: {id: abbr}, g: {eventId: [day, homeId, awayId, hs, as, neutral, ...]} }; hist: {id: [[year, gp, pf, pa, ...]]}
export function eloFit(sport, league, hist, season) {
  const P = ELO_P[sport]; if (!P || !league?.g) return null;
  const [K, HFA, , style, SEED] = P, E = {};
  // history rows come as [year, gp, pf, pa, ...] (data/history) or { y, gp, gpg, gaa } (the page's loader)
  const row = r => (Array.isArray(r) ? { y: r[0], gp: r[1], pf: r[2], pa: r[3] } : { y: r.y, gp: r.gp, pf: r.gpg, pa: r.gaa });
  const seed = id => { const rs = (hist?.[id] || []).map(row).filter(r => r.y < season && r.gp >= 8 && Number.isFinite(r.pf) && Number.isFinite(r.pa)).sort((a, b) => a.y - b.y); if (!rs.length) return 1500; const r = rs[rs.length - 1]; return 1500 + SEED * (r.pf - r.pa) * 0.67; };
  const rows = Object.values(league.g).filter(r => Number.isFinite(r[3]) && Number.isFinite(r[4])).sort((a, b) => a[0] - b[0]);
  for (const r of rows) {
    const [, h, a, hs, as, neu] = r;
    if (E[h] == null) E[h] = seed(h); if (E[a] == null) E[a] = seed(a);
    const diff = E[h] - E[a] + (neu ? 0 : HFA), exp = 1 / (1 + 10 ** (-diff / 400)), res = hs > as ? 1 : hs < as ? 0 : 0.5;
    const k = K * mov(hs - as, hs > as ? diff : -diff, style);
    E[h] += k * (res - exp); E[a] -= k * (res - exp);
  }
  const byAbbr = {};
  for (const [id, ab] of Object.entries(league.t || {})) if (E[id] != null) byAbbr[String(ab).toUpperCase()] = E[id];
  return { byId: E, byAbbr, games: rows.length, hfa: HFA, pp: P[2] };
}
// Elo -> { p: {h, a, d}, margin } for one game (draw share taken from the market where there are draws)
export function eloProbs(fit, homeAbbr, awayAbbr, neutral, drawP = 0) {
  if (!fit) return null;
  const h = fit.byAbbr[String(homeAbbr || "").toUpperCase()], a = fit.byAbbr[String(awayAbbr || "").toUpperCase()];
  if (h == null || a == null) return null;
  const diff = h - a + (neutral ? 0 : fit.hfa), e = 1 / (1 + 10 ** (-diff / 400));
  const d = drawP || 0, ph = clamp(e - d / 2, 0.01, 0.99 - d), pa = clamp(1 - e - d / 2, 0.01, 0.99 - d);
  return { p: norm3({ h: ph, a: pa, d }), margin: diff / 100 * fit.pp, diff };
}

// ---------- Pythagorean ----------
export const PYTH_X = { NBA: 14, WNBA: 14, CBB: 11.5, CBBW: 10, HOOPS: 11.5, NFL: 2.37, CFB: 2.6, GRID: 2.6, NHL: 2.05, PUCK: 2.05, MLB: 1.83, BASE: 1.83, Soccer: 1.35 };
const PYTH_HOME = { NBA: 0.6, WNBA: 0.6, CBB: 0.65, CBBW: 0.65, HOOPS: 0.62, NFL: 0.57, CFB: 0.6, GRID: 0.6, NHL: 0.55, PUCK: 0.55, MLB: 0.54, BASE: 0.54, Soccer: 0.6 };
const pythTeam = (x, pf, pa, gp) => { if (!(pf > 0 && pa > 0)) return null; const p = pf ** x / (pf ** x + pa ** x), w = (gp || 0) / ((gp || 0) + 6); return 0.5 + (p - 0.5) * w; };
export function pythProbs(sport, home, away, neutral, drawP = 0) {
  const x = PYTH_X[sport]; if (!x || !home || !away) return null;
  const ph = pythTeam(x, home.gpg, home.gaa, home.gp), pa = pythTeam(x, away.gpg, away.gaa, away.gp);
  if (ph == null || pa == null) return null;
  let b = ph * (1 - pa) / (ph * (1 - pa) + pa * (1 - ph));
  if (!neutral) b = sg(lg(b) + lg(PYTH_HOME[sport] || 0.58));
  const d = drawP || 0;
  return { p: norm3({ h: b * (1 - d), a: (1 - b) * (1 - d), d }) };
}

// ---------- sharp money ----------
// the market's price moved toward the reported sharp side (0.25 on the log-odds scale; a reverse line move or steam adds 0.15)
export function sharpProbs(mktP, sharp) {
  if (!mktP || !sharp?.side || !(sharp.side === "home" || sharp.side === "away")) return null;
  const z = (sharp.side === "home" ? 1 : -1) * (0.25 + (sharp.rlm || sharp.steam ? 0.15 : 0));
  const d = mktP.d || 0, two = mktP.h / Math.max(1e-9, mktP.h + mktP.a), t = sg(lg(two) + z);
  return { p: { h: t * (1 - d), a: (1 - t) * (1 - d), d } };
}

// ---------- pooling ----------
// geometric pool of the techniques that answered, weights renormalised over them
export function blendProbs(answers, weights) {
  const use = Object.entries(answers).filter(([k, a]) => a && a.p && (weights[k] || 0) > 0);
  const W = use.reduce((s, [k]) => s + weights[k], 0);
  if (!use.length || !(W > 0)) return null;
  const three = use.some(([, a]) => (a.p.d || 0) > 0);
  if (!three) {
    const z = use.reduce((s, [k, a]) => s + weights[k] / W * lg(a.p.h / Math.max(1e-9, a.p.h + a.p.a)), 0), h = sg(z);
    return { h, a: 1 - h, d: 0 };
  }
  const L = o => Math.exp(use.reduce((s, [k, a]) => s + weights[k] / W * Math.log(clamp(a.p[o] || 1e-6, 1e-6, 1)), 0));
  return norm3({ h: L("h"), a: L("a"), d: L("d") });
}
// a side's chance from a technique's answer ("home" / "away" / "draw")
export const sideP = (p, side) => (!p ? null : side === "home" ? p.h : side === "away" ? p.a : p.d);
// the vote on one side: each technique (not the books themselves) says whether it rates the side above the books' price
export function voteOn(answers, side, fair, margin = 0.01) {
  const out = [];
  for (const k of VOTERS) {
    const a = answers[k]; if (!a?.p) continue;
    const p = sideP(a.p, side); if (p == null) continue;
    out.push({ key: k, p, agree: p > fair + margin, against: p < fair - margin });
  }
  const agree = out.filter(v => v.agree).length, against = out.filter(v => v.against).length;
  return { votes: out, agree, against, n: out.length, ok: out.length >= 2 && agree >= Math.ceil(0.6 * out.length) && against <= Math.floor(out.length / 3) };
}
// spreads / totals: a technique's projected margin (or total) -> its chance of covering a line, on a normal curve
const erf = x => { const t = 1 / (1 + 0.3275911 * Math.abs(x)), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
export const normCdf = z => 0.5 * (1 + erf(z / Math.SQRT2));
export const coverP = (mu, line, sd) => (mu == null || !(sd > 0) ? null : 1 - normCdf((line - mu) / sd));

// ---------- learning the weights ----------
// rows: [{ y: "h" | "a" | "d", tech: { key: [h, a, d] | null }, day }] oldest first. Returns per-technique log loss and,
// once there are enough rows, weights fitted on the older 70% that are kept only where the blend beat the books alone on
// the newest 30%, shrunk toward the starting weights by how much data there is.
const ll1 = (p, y) => -Math.log(clamp(p ? (y === "h" ? p[0] : y === "a" ? p[1] : p[2]) : 1e-6, 1e-6, 1));
export function learnBlend(rows, prior) {
  const keys = TECHS.map(t => t.key), score = {}, n = rows.length;
  for (const k of keys) { const rs = rows.filter(r => r.tech?.[k]); score[k] = rs.length ? { n: rs.length, ll: +(rs.reduce((s, r) => s + ll1(r.tech[k], r.y), 0) / rs.length).toFixed(4), llMkt: +(rs.reduce((s, r) => s + ll1(r.tech.mkt, r.y), 0) / rs.length).toFixed(4) } : null; }
  const asAns = r => Object.fromEntries(keys.map(k => [k, r.tech?.[k] ? { p: { h: r.tech[k][0], a: r.tech[k][1], d: r.tech[k][2] || 0 } } : null]));
  const llW = (rs, w) => rs.reduce((s, r) => { const b = blendProbs(asAns(r), w); return s + ll1(b ? [b.h, b.a, b.d] : r.tech.mkt, r.y); }, 0) / Math.max(1, rs.length);
  if (n < LEARN_BLEND_MIN || !rows.every(r => r.tech?.mkt)) return { n, w: null, score };
  const cut = Math.floor(n * 0.7), tr = rows.slice(0, cut), te = rows.slice(cut);
  let w = { ...prior };
  for (let pass = 0; pass < 2; pass++) for (const k of keys) {
    if (k === "mkt") continue;
    let best = { v: w[k] || 0, s: llW(tr, w) };
    for (let v = 0; v <= 0.6001; v += 0.05) { const t = { ...w, [k]: v }, s = llW(tr, t); if (s < best.s - 1e-6) best = { v, s }; }
    w[k] = best.v;
  }
  const mOnly = Object.fromEntries(keys.map(k => [k, k === "mkt" ? 1 : 0])), sMkt = llW(te, mOnly), sFit = llW(te, w);
  if (!(sFit < sMkt)) w = { ...prior };                       // didn't beat the books on new games: keep the start
  const f = n / (n + 300), out = {};
  for (const k of keys) out[k] = +(((prior[k] || 0) + ((w[k] || 0) - (prior[k] || 0)) * f)).toFixed(4);
  return { n, w: out, score, test: { n: te.length, llMkt: +sMkt.toFixed(4), llBlend: +sFit.toFixed(4) } };
}
