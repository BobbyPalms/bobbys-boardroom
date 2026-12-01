// ROSTERS: every unit a team puts on the field, not just a handful of names. Display only: the engine's lineup input
// (applyLineups / rateLineups in boardroom.jsx) is untouched.
//   NFL, NBA, NHL, MLB: ESPN's depth chart (football: offense, defense and special teams; hockey: lines, pairs, goalies,
//   power play and penalty kill; baseball: lineup, rotation, bullpen), skipping anyone listed Out / IR / Doubtful.
//   CFB, WNBA, college hoops, soccer (no depth chart on ESPN): the last game's box score / match squad.
// Each player is rated from his season numbers (routes.js playerRating); a unit's rating is the average of its rated
// players (starters count fully, rotation half), and the roster's power rating weighs the units by how much they matter.

const SITE = "https://site.api.espn.com/apis/site/v2/sports";
export const depthUrl = (sportPath, league, id) => `${SITE}/${sportPath}/${league}/teams/${id}/depthcharts`;
export const DEPTH_SPORTS = new Set(["NFL", "NBA", "NHL", "MLB"]);
export const ROSTER_FAM = { NFL: "foot", CFB: "foot", NBA: "basket", WNBA: "basket", CBB: "basket", CBBW: "basket", NHL: "hockey", MLB: "base", Soccer: "soccer" };
const BAD = /^(out|injured reserve|ir|doubtful|suspension|suspended|pup|nfi|day-to-day-out)$/i;
const bad = s => !!s && (BAD.test(String(s).trim()) || /injured reserve|out for season|^out\b/i.test(String(s)));

// ESPN depth chart -> [{ name, slots: [{ key, pos, list: [{ id, name, status }] }] }]
export function parseDepth(j) {
  return (j?.depthchart || []).map(g => ({
    name: g.name || "",
    slots: Object.entries(g.positions || {}).map(([key, v]) => ({ key: key.toLowerCase(), pos: v.position?.abbreviation || key.toUpperCase(),
      list: (v.athletes || []).filter(a => a?.displayName).map(a => ({ id: String(a.id || a.displayName), name: a.displayName, status: (a.injuries || []).map(i => i.status).filter(Boolean)[0] || "" })) })),
  })).filter(g => g.slots.length);
}

// rating position for each football slot (routes.js playerRating knows QB, RB, WR, TE, DEF, K, P, RET)
const FB_RPOS = k => /^qb/.test(k) ? "QB" : /^(rb|fb|hb)/.test(k) ? "RB" : /^wr/.test(k) ? "WR" : /^te/.test(k) ? "TE" : /^(lt|lg|c|rg|rt|ol|g|t)$/.test(k) ? "OL"
  : /^(pk|k)$/.test(k) ? "K" : /^p$/.test(k) ? "P" : /^(kr|pr)$/.test(k) ? "RET" : /^ls$/.test(k) ? "LS" : /^h$/.test(k) ? "H" : "DEF";
const FB_SIDE = k => /^(lde|rde|de|dt|nt|ldt|rdt|dl|edge)$/.test(k) ? "DL" : /lb$/.test(k) || /^lb/.test(k) ? "LB" : "DB";
const OFF_ORDER = ["qb", "rb", "fb", "wr1", "wr2", "wr3", "wr", "te", "lt", "lg", "c", "rg", "rt"];

// the first healthy player in a slot not already used; whoever above him is hurt goes to the out list
function pickSlot(slot, used, out) {
  const hurt = [];
  for (const a of slot.list) {
    if (bad(a.status)) { hurt.push(a); continue; }
    if (used.has(a.id)) continue;
    for (const h of hurt) if (!out.some(o => o.id === h.id)) out.push({ id: h.id, name: h.name, pos: slot.pos, status: h.status });
    return { ...a, note: hurt.length ? `starting for ${hurt.map(h => `${h.name} (${h.status})`).join(", ")}` : "" };
  }
  for (const h of hurt) if (!out.some(o => o.id === h.id)) out.push({ id: h.id, name: h.name, pos: slot.pos, status: h.status });
  return null;
}
const next = (slot, used, from = 1) => slot?.list.slice(from).find(a => !bad(a.status) && !used.has(a.id)) || null;
const P = (a, pos, rpos, role, note = "") => ({ id: a.id, name: a.name, pos, rpos, role, note: note || a.note || "", status: a.status || "" });

function footballDepth(groups) {
  const out = [], units = [];
  const off = groups.find(g => g.slots.some(s => s.key === "qb")), def = groups.find(g => g.slots.some(s => /cb|^s$|ss|fs/.test(s.key))), st = groups.find(g => g.slots.some(s => s.key === "pk" || s.key === "p"));
  if (off) {
    const used = new Set(), ps = [], slots = [...off.slots].sort((a, b) => (OFF_ORDER.indexOf(a.key) + 99) % 99 - (OFF_ORDER.indexOf(b.key) + 99) % 99);
    for (const s of slots) { const a = pickSlot(s, used, out); if (a) { used.add(a.id); ps.push(P(a, s.pos, FB_RPOS(s.key), "starter")); } }
    // the rotation: the second back, second tight end and the next two receivers
    const rb = off.slots.find(s => s.key === "rb"), te = off.slots.find(s => s.key === "te"), wrs = off.slots.filter(s => /^wr/.test(s.key));
    for (const [s, rp] of [[rb, "RB"], [te, "TE"]]) { const a = next(s, used); if (a) { used.add(a.id); ps.push(P(a, s.pos, rp, "rotation")); } }
    for (let k = 0; k < 2; k++) { const a = wrs.map(s => next(s, used)).find(Boolean); if (a) { used.add(a.id); ps.push(P(a, "WR", "WR", "rotation")); } }
    units.push({ key: "off", label: "OFFENSE", players: ps });
  }
  if (def) {
    const used = new Set(), ps = [];
    for (const s of def.slots) { const a = pickSlot(s, used, out); if (a) { used.add(a.id); ps.push(P(a, s.pos, "DEF", "starter")); } }
    // the rotation up front and at linebacker
    let dl = 0, lb = 0;
    for (const s of def.slots) {
      const side = FB_SIDE(s.key);
      if ((side === "DL" && dl < 2) || (side === "LB" && lb < 1)) { const a = next(s, used); if (a) { used.add(a.id); ps.push(P(a, s.pos, "DEF", "rotation")); side === "DL" ? dl++ : lb++; } }
    }
    units.push({ key: "def", label: "DEFENSE", players: ps });
  }
  if (st) {
    const used = new Set(), ps = [];
    for (const k of ["pk", "p", "ls", "kr", "pr"]) { const s = st.slots.find(x => x.key === k); if (!s) continue; const a = pickSlot(s, used, out); if (a) { used.add(a.id); ps.push(P(a, s.pos, FB_RPOS(k), "starter")); } }
    units.push({ key: "st", label: "SPECIAL TEAMS", players: ps });
  }
  return { units, out, source: "depth" };
}

// one team's box score groups from a game summary: { passing: [athlete...], rushing: [...], ... } (listed best first)
function boxGroups(j, teamId) {
  const t = (j?.boxscore?.players || []).find(p => String(p.team?.id) === String(teamId));
  const g = {};
  for (const s of t?.statistics || []) g[s.name] = (s.athletes || []).filter(a => a.athlete?.displayName).map(a => ({ id: String(a.athlete.id || a.athlete.displayName), name: a.athlete.displayName, pos: a.athlete.position?.abbreviation || "", starter: a.starter === true, dnp: a.didNotPlay === true, stats: a.stats || [], labels: s.labels || [] }));
  return g;
}
function footballBox(j, teamId) {
  const g = boxGroups(j, teamId), used = new Set(), units = [];
  const take = (list, n, pos, rpos, role) => { const ps = []; for (const a of list || []) { if (ps.length >= n) break; if (used.has(a.id)) continue; used.add(a.id); ps.push(P(a, a.pos && rpos !== "DEF" ? a.pos : pos, rpos, role)); } return ps; };
  const off = [...take(g.passing, 1, "QB", "QB", "starter"), ...take(g.rushing, 1, "RB", "RB", "starter"), ...take(g.receiving, 3, "WR", "WR", "starter"), ...take(g.rushing, 1, "RB", "RB", "rotation"), ...take(g.receiving, 2, "WR", "WR", "rotation")];
  // receivers listed as TE keep the tight-end rating
  for (const p of off) if (p.pos === "TE") p.rpos = "TE";
  if (off.length) units.push({ key: "off", label: "OFFENSE", players: off, note: "From the last game's box score: linemen aren't listed there." });
  const dlist = [...(g.defensive || []), ...(g.interceptions || [])];
  const def = [...take(dlist, 11, "DEF", "DEF", "starter"), ...take(dlist, 3, "DEF", "DEF", "rotation")];
  if (def.length) units.push({ key: "def", label: "DEFENSE", players: def, note: "The most active defenders from the last game's box score." });
  used.clear();
  const st = [...take(g.kicking, 1, "K", "K", "starter"), ...take(g.punting, 1, "P", "P", "starter"), ...take(g.kickReturns, 1, "KR", "RET", "starter"), ...take(g.puntReturns, 1, "PR", "RET", "starter")];
  if (st.length) units.push({ key: "st", label: "SPECIAL TEAMS", players: st });
  return { units, out: [], source: "box" };
}

function basketDepth(groups) {
  const g = groups[0]; if (!g) return null;
  const used = new Set(), out = [], start = [], bench = [];
  for (const s of g.slots) { const a = pickSlot(s, used, out); if (a) { used.add(a.id); start.push(P(a, s.pos, "", "starter")); } }
  for (const depth of [1, 2]) for (const s of g.slots) { const a = s.list.slice(depth).find(x => !bad(x.status) && !used.has(x.id)); if (a && bench.length < 5) { used.add(a.id); bench.push(P(a, s.pos, "", "rotation")); } }
  return { units: [{ key: "start", label: "STARTING FIVE", players: start }, { key: "bench", label: "BENCH", players: bench }].filter(u => u.players.length), out, source: "depth" };
}
// box score (parseLineups players): starters, then the bench by minutes
function basketBox(players) {
  const ps = (players || []).filter(p => !p.dnp && p.name);
  const start = ps.filter(p => p.starter).slice(0, 5).map(p => ({ ...P(p, p.pos || "", "", "starter"), min: p.min, line: p.line }));
  const bench = ps.filter(p => !p.starter && (p.min == null || p.min > 0)).sort((a, b) => (b.min ?? 0) - (a.min ?? 0)).slice(0, 5).map(p => ({ ...P(p, p.pos || "", "", "rotation"), min: p.min, line: p.line }));
  return { units: [{ key: "start", label: "STARTING FIVE", players: start }, { key: "bench", label: "BENCH", players: bench }].filter(u => u.players.length), out: [], source: "box" };
}

function hockeyDepth(groups, goalieName) {
  const main = groups.find(g => g.slots.some(s => s.key === "g")) || groups[0]; if (!main) return null;
  const out = [], used = new Set(), slot = k => main.slots.find(s => s.key === k);
  const fwd = [], dmen = [], gs = [];
  for (let line = 0; line < 3; line++) for (const k of ["lw", "c", "rw"]) { const s = slot(k); const a = s?.list.slice(line).find(x => !bad(x.status) && !used.has(x.id)); if (a) { used.add(a.id); fwd.push(P(a, `L${line + 1} ${k.toUpperCase()}`, "", line < 2 ? "starter" : "rotation")); } }
  for (let pair = 0; pair < 3; pair++) for (const k of ["ld", "rd"]) { const s = slot(k); const a = s?.list.slice(pair).find(x => !bad(x.status) && !used.has(x.id)); if (a) { used.add(a.id); dmen.push(P(a, `D${pair + 1} ${k === "ld" ? "L" : "R"}`, "", pair < 2 ? "starter" : "rotation")); } }
  const gl = (slot("g")?.list || []).filter(x => !bad(x.status));
  const named = goalieName ? gl.find(x => x.name.toLowerCase() === String(goalieName).toLowerCase()) : null;
  for (const a of named ? [named, ...gl.filter(x => x !== named)] : gl) if (gs.length < 2) gs.push(P(a, "G", "G", gs.length ? "rotation" : "starter", gs.length ? "backup" : named ? "tonight's starter" : ""));
  for (const s of main.slots) for (const a of s.list) if (bad(a.status) && !out.some(o => o.id === a.id)) out.push({ id: a.id, name: a.name, pos: s.pos, status: a.status });
  const units = [{ key: "fwd", label: "FORWARDS", players: fwd }, { key: "dmen", label: "DEFENSE", players: dmen }, { key: "g", label: "GOALIES", players: gs }];
  const pp = groups.find(g => /power/i.test(g.name)), pk = groups.find(g => /penalty/i.test(g.name));
  const st = [];
  for (const [g, tag] of [[pp, "PP"], [pk, "PK"]]) if (g) { const seen = new Set(); for (const s of g.slots) { const a = s.list.find(x => !bad(x.status) && !seen.has(x.id)); if (a) { seen.add(a.id); st.push(P(a, `${tag} ${s.pos}`, "", "starter")); } } }
  if (st.length) units.push({ key: "st", label: "SPECIAL TEAMS", players: st });
  return { units: units.filter(u => u.players.length), out, source: "depth" };
}
function hockeyBox(players) {
  const ps = (players || []).filter(p => !p.dnp && p.name);
  const isG = p => /^G/.test(p.pos || ""), isD = p => /^D/.test(p.pos || "");
  const by = f => ps.filter(f).sort((a, b) => (b.min ?? 0) - (a.min ?? 0));
  return { units: [{ key: "fwd", label: "FORWARDS", players: by(p => !isG(p) && !isD(p)).slice(0, 12).map((p, i) => ({ ...P(p, p.pos || "F", "", i < 9 ? "starter" : "rotation"), line: p.line })) },
    { key: "dmen", label: "DEFENSE", players: by(isD).slice(0, 6).map((p, i) => ({ ...P(p, "D", "", i < 4 ? "starter" : "rotation"), line: p.line })) },
    { key: "g", label: "GOALIES", players: by(isG).slice(0, 2).map((p, i) => ({ ...P(p, "G", "G", i ? "rotation" : "starter"), line: p.line })) }].filter(u => u.players.length), out: [], source: "box" };
}

function baseDepth(groups, starterName) {
  const g = groups[0]; if (!g) return null;
  const out = [], used = new Set(), slot = k => g.slots.find(s => s.key === k), lineup = [], bench = [], rot = [], pen = [];
  for (const k of ["c", "1b", "2b", "3b", "ss", "lf", "cf", "rf", "dh"]) { const s = slot(k); if (!s) continue; const a = pickSlot(s, used, out); if (a) { used.add(a.id); lineup.push(P(a, s.pos, s.pos, "starter")); } }
  for (const k of ["c", "1b", "2b", "3b", "ss", "lf", "cf", "rf", "dh"]) { const a = next(slot(k), used); if (a && bench.length < 4) { used.add(a.id); bench.push(P(a, slot(k).pos, slot(k).pos, "rotation")); } }
  const sp = (slot("p")?.list || slot("sp")?.list || []).filter(x => !bad(x.status));
  const named = starterName ? sp.find(x => x.name.toLowerCase() === String(starterName).toLowerCase()) : null;
  for (const a of named ? [named, ...sp.filter(x => x !== named)] : sp) if (rot.length < 5) rot.push(P(a, `SP${rot.length + 1}`, "SP", "starter", a === named ? "tonight's starter" : ""));
  for (const k of ["cl", "rp"]) for (const a of (slot(k)?.list || []).filter(x => !bad(x.status))) if (!pen.some(x => x.id === a.id)) pen.push(P(a, k.toUpperCase(), "RP", k === "cl" ? "starter" : "rotation"));
  for (const s of g.slots) for (const a of s.list) if (bad(a.status) && !out.some(o => o.id === a.id)) out.push({ id: a.id, name: a.name, pos: s.pos, status: a.status });
  return { units: [{ key: "lineup", label: "LINEUP", players: [...lineup, ...bench] }, { key: "rot", label: "ROTATION", players: rot }, { key: "pen", label: "BULLPEN", players: pen.slice(0, 6) }].filter(u => u.players.length), out, source: "depth" };
}

// soccer: the XI by line (keeper, defense, midfield, attack) and the bench, from the posted squad or the last match
const SOC_LINE = pos => { const p = String(pos || "").toUpperCase(); return /^G/.test(p) ? "gk" : /^(CD|CB|LB|RB|LWB|RWB|SW|D)(-|$)/.test(p) ? "def" : /^(DM|CM|AM|LM|RM|M)(-|$)/.test(p) ? "mid" : "att"; };
function soccerBox(players) {
  const ps = (players || []).filter(p => p.name), xi = ps.filter(p => p.starter).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  const unit = (key, label) => ({ key, label, players: xi.filter(p => SOC_LINE(p.pos) === key).map(p => ({ ...P(p, p.pos || "", p.pos || "", "starter"), line: p.line })) });
  const bench = ps.filter(p => !p.starter).sort((a, b) => (b.sub === true) - (a.sub === true)).slice(0, 7).map(p => ({ ...P(p, p.pos || "SUB", p.pos || "", "rotation", p.sub ? "came on" : ""), line: p.line }));
  return { units: [unit("gk", "GOALKEEPER"), unit("def", "DEFENSE"), unit("mid", "MIDFIELD"), unit("att", "ATTACK"), { key: "bench", label: "BENCH", players: bench }].filter(u => u.players.length), out: [], source: "box" };
}

// everything -> { units, out, source }. src: { depth (parseDepth), summary (game summary JSON), players (parseLineups
// players for the team), teamId, starter (tonight's goalie / pitcher, when known) }
export function buildRoster(sport, src = {}) {
  const fam = ROSTER_FAM[sport], depth = src.depth || [];
  let r = null;
  if (fam === "foot") r = depth.length ? footballDepth(depth) : src.summary ? footballBox(src.summary, src.teamId) : null;
  else if (fam === "basket") r = (depth.length ? basketDepth(depth) : null) || (src.players ? basketBox(src.players) : null);
  else if (fam === "hockey") r = (depth.length ? hockeyDepth(depth, src.starter) : null) || (src.players ? hockeyBox(src.players) : null);
  else if (fam === "base") r = depth.length ? baseDepth(depth, src.starter) : null;
  else if (fam === "soccer") r = src.players ? soccerBox(src.players) : null;
  if (!r || !r.units.some(u => u.players.length)) return null;
  return r;
}

// how much each unit counts toward the roster's power rating
export const UNIT_WEIGHT = {
  foot: { off: 0.45, def: 0.45, st: 0.1 }, basket: { start: 0.75, bench: 0.25 }, hockey: { fwd: 0.4, dmen: 0.25, g: 0.25, st: 0.1 },
  base: { lineup: 0.5, rot: 0.3, pen: 0.2 }, soccer: { gk: 0.15, def: 0.28, mid: 0.29, att: 0.28, bench: 0 },
};
// a unit's rating: its rated players' average (starters count fully, rotation half), plus any unit grade (football's
// offensive line, graded from the team's protection and run game, counts as five starters)
export function unitRating(u) {
  let s = 0, w = 0;
  for (const p of u.players) if (Number.isFinite(p.rating)) { const k = p.role === "rotation" ? 0.5 : 1; s += k * p.rating; w += k; }
  if (Number.isFinite(u.grade?.rating)) { s += u.grade.rating * (u.grade.weight || 1); w += u.grade.weight || 1; }
  return w ? s / w : null;
}
export function rosterPower(sport, R) {
  if (!R) return null;
  const W = UNIT_WEIGHT[ROSTER_FAM[sport]] || {};
  let s = 0, w = 0;
  for (const u of R.units) { u.rating = unitRating(u); u.rated = u.players.filter(p => Number.isFinite(p.rating)).length; const k = W[u.key] ?? 0; if (u.rating != null && k > 0) { s += k * u.rating; w += k; } }
  R.power = w ? s / w : null;
  return R.power;
}
// football's offensive line has no individual stats: graded from the team's sack rate allowed and yards a carry,
// each as a league percentile (1 = best), on the player scale (62 at the bottom of the league, 84 at the top)
export function lineGrade(cells) {
  const ok = (cells || []).filter(c => c && c.rank && c.n > 1);
  if (!ok.length) return null;
  const s = ok.reduce((a, c) => a + (1 - (c.rank - 1) / (c.n - 1)), 0) / ok.length;
  return { rating: Math.round((62 + 22 * s) * 10) / 10, weight: 5, why: ok.map(c => `${c.txt} (${c.rankTxt})`).join(" · ") };
}
