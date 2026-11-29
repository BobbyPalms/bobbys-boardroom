// The live game tracker (Arena): what's happening in a game right now, from its ESPN summary.
// One reader for every sport: the score by period, the plays (newest first), where the shots came from (basketball,
// hockey), the ball on the field (football), the bases and the count (baseball), win probability, leaders and the
// team stats. Pure functions; the page polls the summary and draws what these return.
import { parseFinal } from "./postgame.js";

export const familyOf = sport => ({ NBA: "basket", WNBA: "basket", CBB: "basket", CBBW: "basket", HOOPS: "basket", NFL: "foot", CFB: "foot", GRID: "foot",
  NHL: "hockey", PUCK: "hockey", MLB: "base", BASE: "base", Soccer: "soccer" }[sport] || "other");
const num = v => { const x = Number(v); return Number.isFinite(x) ? x : null; };
const valid = c => c && Number.isFinite(c.x) && Number.isFinite(c.y) && Math.abs(c.x) < 1000 && Math.abs(c.y) < 1000;

// basketball: ESPN puts every shot on a half court (x 0-50 across, y 0-47 out from the baseline). On the full court
// (94 x 50) the away team shoots at the left basket, the home team at the right one.
export function courtSpot(c, side) {
  if (!valid(c) || c.x < -2 || c.x > 52 || c.y < -2 || c.y > 50) return null;
  return side === "home" ? { x: 94 - c.y, y: 50 - c.x } : { x: c.y, y: c.x };
}
// hockey: rink coordinates already (x -100..100, y -42.5..42.5) -> a 200 x 85 picture
export function rinkSpot(c) {
  if (!valid(c) || Math.abs(c.x) > 100 || Math.abs(c.y) > 43) return null;
  return { x: c.x + 100, y: 42.5 - c.y };
}
// football: "KC 35" (the team's own 35) -> yards from the left goal line, with the away team defending the left end
export function yardX(text, away, home) {
  const m = String(text || "").trim().match(/^([A-Za-z.&' ]+?)\s+(\d{1,2})$/), mid = /^50$|^midfield$/i.test(String(text || "").trim());
  if (mid) return 50;
  if (!m) return null;
  const t = m[1].trim().toUpperCase(), y = Number(m[2]);
  if (t === String(away || "").toUpperCase()) return y;
  if (t === String(home || "").toUpperCase()) return 100 - y;
  return null;
}

// "4th Quarter" -> Q4, "2nd Half" -> 2H, "3rd" (hockey) -> P3, baseball's Bottom 9 -> Bot 9
export function shortPeriod(pd) {
  if (!pd) return "";
  const d = String(pd.displayValue || ""), n = pd.number;
  if (/^(top|bottom)$/i.test(pd.type || "") && n != null) return `${/^top/i.test(pd.type) ? "Top" : "Bot"} ${n}`;
  let m = d.match(/^(\d)(?:st|nd|rd|th) Quarter$/i); if (m) return `Q${m[1]}`;
  m = d.match(/^(\d)(?:st|nd|rd|th) Half$/i); if (m) return `${m[1]}H`;
  m = d.match(/^(\d)(?:st|nd|rd|th)$/i); if (m) return `P${m[1]}`;
  return d || (n != null ? String(n) : "");
}
export function liveFeed(j, sport) {
  const F = parseFinal(j, sport);
  if (!F) return null;
  const fam = familyOf(sport), comp = j?.header?.competitions?.[0] || {};
  const sideOf = id => (id == null ? null : String(id) === F.away.id ? "away" : String(id) === F.home.id ? "home" : null);
  const st = comp.status?.type || {};
  const state = st.state || (F.done ? "post" : "in");
  // the plays, newest first
  let raw = [];
  if (fam === "foot") raw = [...(j.drives?.previous || []).flatMap(d => d.plays || []), ...(j.drives?.current?.plays || [])];
  else if (fam === "soccer") raw = (j.keyEvents || []).length ? j.keyEvents : (j.commentary || []).map(c => ({ ...c.play, text: c.text || c.play?.text, clock: c.time || c.play?.clock }));
  else raw = j.plays || [];
  const plays = raw.filter(p => p && (p.text || p.type?.text)).map((p, i) => ({
    id: String(p.id ?? `${i}`), text: String(p.text || p.type?.text || "").replace(/\s+/g, " ").trim(), kind: p.type?.text || "",
    period: shortPeriod(p.period), clock: p.clock?.displayValue || "",
    as: num(p.awayScore), hs: num(p.homeScore), scoring: p.scoringPlay === true, side: sideOf(p.team?.id), seq: num(p.sequenceNumber) ?? i,
  })).sort((a, b) => b.seq - a.seq);
  // where the shots came from (the newest 60), the last one marked
  let shots = [];
  if (fam === "basket" || fam === "hockey") {
    const src = (j.plays || []).filter(p => p.shootingPlay && valid(p.coordinate)).slice(-60);
    shots = src.map((p, i) => { const side = sideOf(p.team?.id), at = fam === "basket" ? courtSpot(p.coordinate, side) : rinkSpot(p.coordinate);
      return at ? { ...at, side, made: p.scoringPlay === true, last: i === src.length - 1, text: p.text || "" } : null; }).filter(Boolean);
  }
  // the situation: football (down, distance, ball on), baseball (count, outs, runners)
  const s = j.situation || comp.situation || null;
  let situation = null;
  if (fam === "foot" && s) {
    const ballOn = s.possessionText || (s.downDistanceText || "").split(" at ")[1] || "";
    const x = yardX(ballOn, F.away.abbr, F.home.abbr), poss = sideOf(s.possession);
    const dir = poss === "away" ? 1 : poss === "home" ? -1 : 0;
    situation = { kind: "foot", text: s.downDistanceText || s.shortDownDistanceText || "", poss, x, toGo: num(s.distance), firstDown: x != null && dir && num(s.distance) != null ? Math.max(0, Math.min(100, x + dir * num(s.distance))) : null, redZone: s.isRedZone === true, last: s.lastPlay?.text || "" };
  }
  if (fam === "base") {
    const last = [...(j.plays || [])].reverse().find(p => p.outs != null || p.pitchCount) || {};
    const pick = k => (s ? s[k] : last[k]);                    // the live situation, when the feed has one, is the whole truth
    const cnt = s ? { balls: num(s.balls), strikes: num(s.strikes) } : { balls: num(last.pitchCount?.balls), strikes: num(last.pitchCount?.strikes) };
    situation = { kind: "base", balls: cnt.balls ?? 0, strikes: cnt.strikes ?? 0, outs: num(pick("outs")) ?? 0, on: [!!pick("onFirst"), !!pick("onSecond"), !!pick("onThird")],
      batter: s?.batter?.athlete?.displayName || "", pitcher: s?.pitcher?.athlete?.displayName || "", inning: plays[0]?.period || "" };
  }
  const wp = (j.winprobability || []).map(x => num(x.homeWinPercentage)).filter(v => v != null);
  const poss = (F.teamStats || []).find(r => /possession/i.test(r.label));
  return { F, fam, state, detail: st.shortDetail || st.detail || F.detail || "", plays, shots, situation, wp, last: plays[0] || null,
    possession: poss ? { a: parseFloat(poss.a), h: parseFloat(poss.h) } : null };
}

// ---------- live game state for pricing (board rows and summaries) ----------
// The scoreboard's situation (every live game, every refresh): who has the ball, where, down and distance, timeouts.
export function situationOf(row, sport) {
  const s = row?.sit; if (!s) return null;
  const sideOf = id => (id == null ? null : String(id) === String(row.homeId) ? "home" : String(id) === String(row.awayId) ? "away" : null);
  const out = { poss: sideOf(s.possession), toH: num(s.homeTimeouts), toA: num(s.awayTimeouts),
    last: String(s.lastPlay?.text || "").slice(0, 160) };
  if (familyOf(sport) === "foot") {
    const x = yardX(s.possessionText || "", row.away?.abbr, row.home?.abbr);
    out.down = num(s.down); out.dist = num(s.distance); out.redZone = s.isRedZone === true; out.text = s.downDistanceText || s.shortDownDistanceText || "";
    // yards to the goal the team with the ball is driving at (the away team drives right, toward x = 100)
    out.ytg = x == null || !out.poss ? null : out.poss === "away" ? 100 - x : x;
  }
  return out;
}
// NFL-style expected points of the drive in progress, by yards to the goal (interpolated), less for later downs [J]
const EP_YTG = [[1, 6.0], [10, 4.9], [20, 4.1], [30, 3.5], [40, 2.9], [50, 2.3], [60, 1.8], [70, 1.2], [75, 0.9], [80, 0.6], [90, 0.0], [99, -0.4]];
export function drivePoints(ytg, down = 1, dist = 10) {
  if (!Number.isFinite(ytg)) return null;
  const y = Math.max(1, Math.min(99, ytg));
  let ep = EP_YTG[EP_YTG.length - 1][1];
  for (let i = 0; i + 1 < EP_YTG.length; i++) { const [y1, e1] = EP_YTG[i], [y2, e2] = EP_YTG[i + 1]; if (y >= y1 && y <= y2) { ep = e1 + (e2 - e1) * (y - y1) / (y2 - y1); break; } }
  const d = Number.isFinite(down) ? down : 1, long = Number.isFinite(dist) && dist > 7;
  return ep - (d === 2 ? 0.3 : d === 3 ? (long ? 0.9 : 0.6) : d === 4 ? (y <= 35 ? 1.0 : 2.0) : 0) - (long && d < 3 ? 0.2 : 0);
}
// From the live summary (polled for each live game): fouls, players in foul trouble, in-game injury reports and the
// current scoring run. Foul trouble: 5 fouls in the NBA / WNBA, 4 in college (one from fouling out).
export function liveExtras(j, feed, sport) {
  if (!feed) return null;
  const F = feed.F, fam = familyOf(sport), out = { fouls: null, trouble: { away: [], home: [] }, injuries: [], run: null };
  if (fam === "basket") {
    const row = (F.teamStats || []).find(r => /^(total )?fouls$|personal fouls/i.test(r.label));
    if (row) out.fouls = { a: parseFloat(row.a) || 0, h: parseFloat(row.h) || 0 };
    const lim = /NBA|WNBA/.test(sport) ? 5 : 4;
    for (const team of j?.boxscore?.players || []) {
      const side = String(team.team?.id) === F.home.id ? "home" : String(team.team?.id) === F.away.id ? "away" : null;
      if (!side) continue;
      for (const st of team.statistics || []) {
        const i = (st.labels || st.names || []).findIndex(l => /^(PF|fouls)$/i.test(l));
        if (i < 0) continue;
        for (const a of st.athletes || []) { const pf = parseFloat(a.stats?.[i]); if (pf >= lim && a.starter !== false) out.trouble[side].push(`${a.athlete?.shortName || a.athlete?.displayName || "?"} (${pf})`); }
      }
    }
  }
  // injuries reported in the play-by-play (the newest 40 plays)
  for (const p of feed.plays.slice(0, 40)) if (/\binjur(y|ed)\b|\bis down\b|helped off|carted off/i.test(p.text)) out.injuries.push({ side: p.side, text: p.text.slice(0, 120) });
  // the current run: points each side scored over the newest scoring plays (up to 8), and since when
  const sc = feed.plays.filter(p => p.as != null && p.hs != null);
  if (sc.length >= 2) {
    const now = sc[0], back = sc[Math.min(sc.length - 1, 8)];
    out.run = { a: now.as - back.as, h: now.hs - back.hs, since: `${back.period} ${back.clock}`.trim() };
  }
  return out;
}
