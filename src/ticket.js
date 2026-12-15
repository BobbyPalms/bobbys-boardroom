// Outside tickets: a sportsbook bet slip (FanDuel, DraftKings, BetMGM...) read from a screenshot and tracked like a
// Kalshi ticket. The screenshot is read on the person's device (text recognition in the browser), this file turns that
// text into a draft ticket (book, stake, payout, legs), and the person checks every leg before it's saved. It also grades
// player props from the game's box score.

// ---------- which book ----------
export const OUT_BOOKS = ["FanDuel", "DraftKings", "BetMGM", "Caesars", "ESPN BET", "Fanatics", "bet365", "Hard Rock Bet", "BetRivers", "Bally Bet", "PrizePicks", "Underdog", "Other"];
// Dec 14: FanDuel's screenshots never say "FanDuel"; its own words do (Bet Protect, Rewards points, Total Charged). "DK"
// alone is not DraftKings: it's also a name (DK Metcalf)
const BOOK_RX = [["FanDuel", /fan\s?duel|\bfd\b|bet protect|pts pending|total charged/i], ["DraftKings", /draft\s?kings|\bdk\s?(sportsbook|crowns?)\b/i], ["BetMGM", /bet\s?mgm|\bmgm\b/i], ["Caesars", /caesars/i], ["ESPN BET", /espn\s?bet/i], ["Fanatics", /fanatics/i],
  ["bet365", /bet\s?365/i], ["Hard Rock Bet", /hard\s?rock/i], ["BetRivers", /bet\s?rivers/i], ["Bally Bet", /bally/i], ["PrizePicks", /prize\s?picks/i], ["Underdog", /underdog/i]];
export const detectBook = text => (BOOK_RX.find(([, rx]) => rx.test(text || "")) || ["Other"])[0];

// ---------- player stats a prop can be on ----------
// key -> words that name it on a ticket; sports it applies to; how it is read from the box score (labels by stat group)
export const PROP_STATS = {
  pra: { words: ["pts + reb + ast", "points + rebounds + assists", "pts+reb+ast", "pra"], hoops: true },
  pr: { words: ["pts + reb", "points + rebounds", "pts+reb"], hoops: true },
  pa: { words: ["pts + ast", "points + assists", "pts+ast"], hoops: true },
  ra: { words: ["reb + ast", "rebounds + assists", "reb+ast"], hoops: true },
  threes: { words: ["3-pointers made", "3 pointers made", "three pointers made", "made threes", "threes made", "3-pointers", "3 pointers", "three pointers", "threes", "3pt made"], hoops: true },
  points: { words: ["points", "pts"], hoops: true, hockey: true },
  rebounds: { words: ["rebounds", "reb", "rebs"], hoops: true },
  assists: { words: ["assists", "ast"], hoops: true, hockey: true, soccer: true },
  steals: { words: ["steals"], hoops: true },
  blocks: { words: ["blocks", "blocked shots"], hoops: true },
  turnovers: { words: ["turnovers"], hoops: true },
  rush_rec_yds: { words: ["rushing + receiving yards", "rush + rec yds", "rush + rec yards", "rushing & receiving yards"], football: true },
  pass_yds: { words: ["passing yards", "pass yds", "passing yds"], football: true },
  pass_td: { words: ["passing touchdowns", "passing tds", "pass tds", "passing td"], football: true },
  completions: { words: ["pass completions", "completions"], football: true },
  pass_att: { words: ["pass attempts", "passing attempts"], football: true },
  ints: { words: ["interceptions thrown", "passing interceptions", "interceptions"], football: true },
  rush_yds: { words: ["rushing yards", "rush yds", "rushing yds"], football: true },
  rush_att: { words: ["rushing attempts", "rush attempts", "carries"], football: true },
  rec_yds: { words: ["receiving yards", "rec yds", "receiving yds"], football: true },
  receptions: { words: ["receptions", "catches", "total receptions"], football: true },
  anytime_td: { words: ["anytime touchdown scorer", "anytime touchdown", "anytime td scorer", "anytime td", "to score a touchdown", "touchdown scorer", "td scorer"], football: true, yes: true },
  shots_on_goal: { words: ["shots on goal", "sog"], hockey: true },
  saves: { words: ["goalie saves", "saves"], hockey: true, soccer: true },
  anytime_goal: { words: ["anytime goalscorer", "anytime goal scorer", "anytime goal", "to score a goal", "goalscorer", "goal scorer", "to score"], hockey: true, soccer: true, yes: true },
  goals: { words: ["goals"], hockey: true, soccer: true },
  shots_on_target: { words: ["shots on target"], soccer: true },
  shots: { words: ["shots"], soccer: true },
  home_run: { words: ["to hit a home run", "home runs", "home run", "hr"], baseball: true },
  hits_runs_rbis: { words: ["hits + runs + rbis", "hits+runs+rbis", "h+r+rbi"], baseball: true },
  rbis: { words: ["rbis", "rbi", "runs batted in"], baseball: true },
  hits: { words: ["hits"], baseball: true },
  runs: { words: ["runs scored", "runs"], baseball: true },
  strikeouts: { words: ["pitcher strikeouts", "strikeouts", "ks"], baseball: true },
  hits_allowed: { words: ["hits allowed"], baseball: true },
  earned_runs: { words: ["earned runs allowed", "earned runs"], baseball: true },
  other: { words: [], manual: true },
};
export const STAT_NAME = { pra: "Pts + Reb + Ast", pr: "Pts + Reb", pa: "Pts + Ast", ra: "Reb + Ast", threes: "3-pointers made", points: "Points", rebounds: "Rebounds", assists: "Assists", steals: "Steals", blocks: "Blocks", turnovers: "Turnovers",
  rush_rec_yds: "Rush + rec yards", pass_yds: "Passing yards", pass_td: "Passing TDs", completions: "Completions", pass_att: "Pass attempts", ints: "Interceptions", rush_yds: "Rushing yards", rush_att: "Rushing attempts", rec_yds: "Receiving yards", receptions: "Receptions", anytime_td: "Anytime TD",
  shots_on_goal: "Shots on goal", saves: "Saves", anytime_goal: "Anytime goal", goals: "Goals", shots_on_target: "Shots on target", shots: "Shots", home_run: "Home run", hits_runs_rbis: "Hits + runs + RBIs", rbis: "RBIs", hits: "Hits", runs: "Runs", strikeouts: "Strikeouts", hits_allowed: "Hits allowed", earned_runs: "Earned runs", other: "Other (settle by hand)" };
const HOOPS = new Set(["NBA", "WNBA", "CBB", "CBBW"]), FOOT = new Set(["NFL", "CFB"]);
const fam = sp => (HOOPS.has(sp) ? "hoops" : FOOT.has(sp) ? "football" : sp === "NHL" ? "hockey" : sp === "MLB" ? "baseball" : sp === "Soccer" ? "soccer" : null);
export const statsFor = sp => Object.keys(PROP_STATS).filter(k => k === "other" || PROP_STATS[k][fam(sp)]);
export const propLabel = p => !p ? "" : PROP_STATS[p.stat]?.yes ? `${p.player} ${p.side === "no" ? "NO " : ""}${STAT_NAME[p.stat]}` : `${p.player} ${p.side === "under" ? "under" : "over"} ${p.line ?? "?"} ${(STAT_NAME[p.stat] || p.stat || "").toLowerCase()}`;

// ---------- one prop's text -> { player, stat, side, line } ----------
const STAT_LIST = Object.entries(PROP_STATS).flatMap(([k, s]) => s.words.map(w => [k, w])).sort((a, b) => b[1].length - a[1].length);
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function parseProp(text, sport = null) {
  let t = ` ${String(text || "").replace(/[’']/g, "'").replace(/\s+/g, " ").trim()} `;
  const low = t.toLowerCase();
  let stat = null, at = -1, wlen = 0;
  for (const [k, w] of STAT_LIST) {
    if (sport && k !== "other" && !PROP_STATS[k][fam(sport)] && fam(sport)) continue;
    const m = low.match(new RegExp(`(^|[^a-z])${esc(w)}(?=[^a-z]|$)`)); if (m) { stat = k; at = m.index + m[1].length; wlen = w.length; break; }
  }
  if (!stat) return null;
  let side = null, line = null, m;
  if (PROP_STATS[stat].yes) side = /\bno\b/i.test(t.replace(/\bno\.?\s*\d/i, "")) && !/\byes\b/i.test(t) ? "no" : "yes";
  if ((m = t.match(/\b(over|under|o|u)\s?(\d+(?:\.\d+)?)/i))) { side = m[1][0].toLowerCase() === "u" ? "under" : "over"; line = parseFloat(m[2]); }
  else if ((m = t.match(/\b(\d+)\s?\+/))) { side = "over"; line = parseInt(m[1], 10) - 0.5; }        // "25+ points" = over 24.5
  if (PROP_STATS[stat].yes && line != null && line > 0.5) { /* "2+ touchdowns": stays an over on the count */ }
  else if (PROP_STATS[stat].yes) line = null;
  // the player: the words before the stat (or before "over/under"), less market words and odds
  let who = t.slice(0, at >= 0 ? at : t.length);
  who = who.replace(/\b(over|under|o|u)\s?\d+(\.\d+)?/ig, " ").replace(/\b\d+\s?\+/g, " ").replace(/[+-]\d{3,}/g, " ")
    .replace(/\b(player|props?|alt(ernate)?|milestones?|to record|to have|yes|no|total|o\/u)\b/ig, " ").replace(/\s[-–]\s|[|:]/g, " ").replace(/\s+/g, " ").trim();
  { const w = who.split(" "); for (let k = 1; k <= w.length / 2; k++) if (w.length % k === 0 && w.join(" ") === Array(w.length / k).fill(w.slice(0, k).join(" ")).join(" ")) { who = w.slice(0, k).join(" "); break; } }
  { const parts = who.split(" "); const h = Math.floor(parts.length / 2); if (parts.length >= 4 && parts.slice(0, h).join(" ") === parts.slice(h).join(" ")) who = parts.slice(0, h).join(" "); }
  if (!who || who.length < 3) { const after = t.slice(at + wlen).replace(/[+-]\d{3,}/g, " ").replace(/\b(over|under|yes|no)\b.*$/i, " ").replace(/\s[-–]\s|[|:]/g, " ").trim(); who = after; }
  // FanDuel's second line names the player: "DK METCALF - ALT RECEIVING YDS" (kept in the first line's casing)
  { const fm = t.match(/\|\s*([a-z.' ]{3,40}?)\s[-–]\s/i); if (fm && !/either|player|total|game/i.test(fm[1])) { const nm = fm[1].trim(), i = t.toLowerCase().indexOf(nm.toLowerCase()); who = i >= 0 && i < t.indexOf("|") ? t.slice(i, i + nm.length) : nm; } }
  // "DK Metcalf or Jaylen Warren · Either player - anytime touchdown scorer": wins if either does (graded that way)
  who = who.replace(/\beither( player)?\b|\bplayers?\b/ig, " ").replace(/\b(yards?|yds|receiving|rushing|passing|points|rebounds|assists)\b/ig, " ").replace(/\s+/g, " ").trim();
  { const w = who.split(" "), h = w.length / 2; if (w.length >= 2 && Number.isInteger(h) && w.slice(0, h).join(" ").toLowerCase() === w.slice(h).join(" ").toLowerCase()) who = w.slice(0, h).join(" "); }
  return { player: who.replace(/\s+/g, " ").trim().slice(0, 60), stat, side: side || "over", line };
}
// "A or B" -> ["A", "B"] (an either-player prop), else [name]
export const propPlayers = name => String(name || "").split(/\s+or\s+/i).map(x => x.trim()).filter(Boolean);

// ---------- the whole ticket ----------
const MONEY = "\\$\\s?([\\d,]+(?:\\.\\d{1,2})?)";
const moneyAfter = (text, words) => { const m = String(text).match(new RegExp(`(?:${words})\\s*:?\\s*${MONEY}`, "i")); return m ? parseFloat(m[1].replace(/,/g, "")) : null; };
const isMatchup = l => /\S\s+(@|vs\.?|v\.?|at)\s+\S/i.test(l) && !/\b(over|under)\s?\d/i.test(l) && !/[+-]\d+(\.\d+)?\s*$/.test(l.trim());
const oddsIn = l => { const m = [...String(l).matchAll(/(?:^|[\s(])([+-]\d{3,5})(?=$|[\s)])/g)].map(x => parseInt(x[1], 10)).filter(v => Math.abs(v) >= 100); return m.length ? m[m.length - 1] : null; };
const JUNK = /^(bet ?slip|my bets|open|settled|cash ?out|share|bet placed|placed|ticket|receipt|id[:#]?|bet id|done|reuse selections|keep picks|edit|close|back|\d{1,2}:\d{2}( ?[ap]m)?|.*\b(?:am|pm)\b.*\b(?:et|est|edt)\b.*|.*\b(?:rewards|pts pending|bet protect|profit boost|odds boost)\b.*|\(inc\..*)$/i;
// screenshot icons the reader turns into stray marks ("©", "®", "@", "a}") at a line's ends
const ICON = "(?:[©®@•·|{}\\[\\]<>»«]+|[a-z][}\\])])";
const unicon = l => l.replace(new RegExp(`^(?:${ICON}\\s+)+`, "i"), "").replace(new RegExp(`(?:\\s+${ICON})+$`, "i"), "").replace(/\s+/g, " ").trim();
// FanDuel's collapsed summary ("Steelers Moneyline, Over 37.5 Total Points, DK Metcalf...") repeats the legs listed below
const SUMMARY = l => (l.match(/,/g) || []).length >= 2 || /(\.\.\.|…)\s*$/.test(l);
// text -> { book, stake, payout, toWin, odds, sgp, legs: [{ kind: "team" | "prop", text, matchup, odds, prop }] }
// Legs end at their game line ("Knicks @ Heat"); a same-game parlay lists several legs above one game line. Inside a game's
// lines, each selection ("Over 27.5", "Chiefs -3.5", "25+ Points", "Moneyline") starts a leg, and the market line under
// it ("Jalen Brunson - Points", "Total Points") belongs to it. A team name alone followed by "Moneyline" is that ML.
const SEL = /\b(over|under|o|u)\s?\d+(\.\d+)?\b|(?:^|\s)[+-]\d{1,2}(\.5|\.0)?(?=\s|$)|\b\d+\s?\+(?!\d)|\banytime\b|\bto score\b|\b(pk|pick'?em)\b|\bdraw\b/i;
const MARKET_ONLY = /^(moneyline|money line|ml|to win|match result|1x2|winner)(\s+[+-]\d{3,5})?$/i;
const DESC = /\b(points|total|spread|alt|line|rebounds|assists|yards|receptions|touchdown|td|goals|shots|saves|hits|runs|rbis?|strikeouts|threes|3-pointers|o\/u|player|props?|handicap|run line|puck line)\b/i;
const ODDS_ONLY = /^[+-]\d{3,5}$/;
export function parseTicket(text, { sport = null } = {}) {
  const raw = String(text || "").replace(/\r/g, ""), lines = raw.split("\n").map(l => unicon(l.replace(/\s+/g, " ").trim())).filter(l => l && !JUNK.test(l) && !SUMMARY(l));
  const book = detectBook(raw);
  let stake = moneyAfter(raw, "total wager|wager|total stake|stake|bet amount|risk|amount wagered|bet");
  let payout = moneyAfter(raw, "total payout|potential payout|total return|potential return|payout|to pay|returns?|paid");
  const toWin = moneyAfter(raw, "to win|potential win(?:nings)?|win amount");
  // FanDuel: "$50.00 $661.13" over "TOTAL CHARGED: $51.50 TOTAL PAYOUT": the bet, then the payout; "total charged" is the
  // bet plus Bet Protect's fee
  let stake2 = null, payout2 = null;
  { const L = raw.split("\n").map(l => l.trim()).filter(Boolean); for (let i = 0; i < L.length - 1; i++) { const m = L[i].match(/^\$\s?([\d,]+\.\d{2})\s+\$\s?([\d,]+\.\d{2})$/); if (m && /payout|to win|return/i.test(L[i + 1])) { stake2 = parseFloat(m[1].replace(/,/g, "")); payout2 = parseFloat(m[2].replace(/,/g, "")); break; } } }
  const charged = moneyAfter(raw, "total charged"), protect = /bet protect/i.test(raw), boosted = /profit boost|odds boost|boost(ed)?\b/i.test(raw);
  if (stake2 != null) { stake = stake2; payout = payout2; }
  const sgp = /same game parlay|\bsgp\b|sgpx|parlay\+(?!\d)|sgpmax/i.test(raw);
  const HEAD = /^(same game parlay|sgp\S*|\d+ ?(leg|pick)s?( (same game )?parlay)?|parlay|straight( bet)?|single|player props?|bet slip)\b/i;
  const legs = [], seenGames = [];
  let block = [];
  const flush = matchup => {
    const out = []; let cur = null, orphan = null;
    for (const l of block) {
      if (HEAD.test(l) && !SEL.test(l.replace(HEAD, ""))) continue;
      if (ODDS_ONLY.test(l)) { if (cur && cur.odds == null) cur.odds = parseInt(l, 10); continue; }
      if (MARKET_ONLY.test(l)) { const o = oddsIn(l); out.push(cur = { lines: [`${orphan || ""} ML`.trim()], odds: o, ml: true }); orphan = null; continue; }
      if (SEL.test(l.replace(/(?:^|\s)[+-]\d{3,5}(?=\s|$)/g, " "))) {
        const named = /[a-z]{3,}/i.test(l.replace(/\b(over|under|o|u)\b|\d+(\.\d+)?|\+|-|anytime|to score|draw|either|players?|touchdowns?|td|scorer|goal ?scorer|first|last|alt\b/ig, ""));
        out.push(cur = { lines: [named || !orphan ? l : `${orphan} ${l}`], odds: oddsIn(l) }); orphan = null; continue;
      }
      if (cur && cur.lines.length === 1 && (DESC.test(l) || cur.lines[0].split(" ").some(w => w.length > 3 && l.includes(w)))) { cur.lines.push(l); if (cur.odds == null) cur.odds = oddsIn(l); continue; }
      orphan = l;
    }
    block = [];
    for (const c of out) {
      const joined = c.lines.join(" | "), clean = c.lines[0].replace(/(?:^|\s)[+-]\d{3,5}(?=\s|$)/g, " ").replace(/\s+/g, " ").trim();
      const prop = c.ml ? null : parseProp(joined, sport);
      const gameTotal = /total points|game total|total goals|total runs|^\s*(over|under)\s?\d/i.test(joined) && !/[a-z]{3,}.*\b(over|under)\b/i.test(c.lines[0].replace(/^(over|under).*/i, ""));
      if (prop && !gameTotal && prop.player) legs.push({ kind: "prop", text: joined, matchup: matchup || null, odds: c.odds ?? null, prop });
      else {
        const tot = clean.match(/\b(over|under)\s?\d+(\.\d+)?/i);
        const t = tot && gameTotal && matchup ? `${matchup.replace(/\s(@|vs\.?|v\.?|at)\s/i, " / ")} ${tot[0]}` : clean;
        legs.push({ kind: "team", text: t, matchup: matchup || null, odds: c.odds ?? null, ...(tot && gameTotal && !matchup ? { _tot: tot[0] } : {}) });
      }
    }
  };
  for (const l of lines) {
    if (/(total wager|wager|stake|bet amount|payout|to win|to pay|returns?|charged)\b.*\$|\$\s?\d[\d,]*\.\d{2}|^(total payout|total charged)/i.test(l)) { if (block.length) flush(null); continue; }
    if (isMatchup(l)) { seenGames.push(l.replace(/\s+\d{1,2}:\d{2}\s?[ap]m(\s?[ecmp][sd]?t)?\s*$/i, "").trim()); flush(l.replace(/\s+\d{1,2}:\d{2}\s?[ap]m(\s?[ecmp][sd]?t)?\s*$/i, "").trim()); continue; }
    block.push(l);
  }
  if (block.length) flush(null);
  // one game on the ticket (a same-game parlay, or FanDuel listing the game above its legs): every leg is in it
  const games = [...new Set([...legs.map(l => l.matchup), ...seenGames].filter(Boolean))];
  if (games.length === 1) for (const l of legs) { if (!l.matchup) l.matchup = games[0]; if (l._tot) l.text = `${games[0].replace(/\s(@|vs\.?|v\.?|at)\s/i, " / ")} ${l._tot}`; }
  for (const l of legs) delete l._tot;
  // the ticket's own price: stake and payout (or to-win), else the odds printed at the top
  const dec = stake > 0 && payout > stake ? payout / stake : stake > 0 && toWin > 0 ? 1 + toWin / stake : null;
  const top = lines.slice(0, 4).map(oddsIn).find(o => o != null);
  const odds = dec ? (dec >= 2 ? Math.round((dec - 1) * 100) : Math.round(-100 / (dec - 1))) : top ?? null;
  // a boosted price: the payout's price beats the odds printed at the top (FanDuel strikes the old one through)
  const listed = top != null && odds != null && Math.abs(top - odds) > Math.max(5, Math.abs(top) * 0.03) ? top : null;
  const fee = charged != null && stake != null && charged > stake && charged - stake <= stake * 0.25 ? Math.round((charged - stake) * 100) / 100 : null;
  return { book, stake, payout: payout ?? (stake && toWin ? +(stake + toWin).toFixed(2) : null), toWin: toWin ?? (stake && payout ? +(payout - stake).toFixed(2) : null), odds, dec: dec || null, sgp, legs: legs.slice(0, 20), lines,
    ...(fee != null ? { fee, charged } : {}), ...(protect ? { protect: true } : {}), ...(listed != null && (boosted || odds > listed) ? { listed } : {}) };
}

// ---------- grading a prop from the box score ----------
// players: postgame.parseFinal(summary).players -> { away: [{ name, labels, rows: [{ name, stats }] }], home: [...] }
const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b\.?/g, "").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
export function findPlayer(players, name) {
  const want = norm(name); if (!want) return null;
  const all = [];
  for (const side of ["away", "home"]) for (const g of players?.[side] || []) for (const r of g.rows || []) all.push({ side, g, r, n: norm(r.name) });
  const exact = all.filter(x => x.n === want);
  if (exact.length) return exact;
  const last = want.split(" ").slice(-1)[0], first = want[0];
  const close = all.filter(x => x.n.endsWith(" " + last) && x.n[0] === first);
  if (close.length && new Set(close.map(x => x.n)).size === 1) return close;
  const sub = all.filter(x => x.n.includes(want) || want.includes(x.n));
  return sub.length && new Set(sub.map(x => x.n)).size === 1 ? sub : null;
}
const cell = (hit, labels, group = null) => {
  for (const h of hit) {
    if (group && !group.test(h.g.name || "")) continue;
    for (const lab of [].concat(labels)) { const i = (h.g.labels || []).findIndex(x => String(x).toUpperCase() === lab); if (i >= 0) { const v = String(h.r.stats[i] ?? ""); const n = parseFloat(v.split(/[-/]/)[0]); if (Number.isFinite(n)) return n; } }
  }
  return null;
};
export function statValue(sport, stat, players, name) {
  const hit = findPlayer(players, name); if (!hit) return { found: false };
  const f = fam(sport), sum = (...xs) => (xs.some(x => x == null) ? null : xs.reduce((a, b) => a + b, 0)), c = (l, g) => cell(hit, l, g);
  let v = null;
  if (f === "hoops") {
    const P = c("PTS"), R = c("REB"), A = c("AST");
    v = { points: P, rebounds: R, assists: A, pra: sum(P, R, A), pr: sum(P, R), pa: sum(P, A), ra: sum(R, A), threes: c("3PT"), steals: c("STL"), blocks: c("BLK"), turnovers: c("TO") }[stat];
  } else if (f === "football") {
    const rushTD = c("TD", /rush/i) ?? 0, recTD = c("TD", /receiv/i) ?? 0, ry = c("YDS", /rush/i), cy = c("YDS", /receiv/i);
    v = { pass_yds: c("YDS", /pass/i), pass_td: c("TD", /pass/i), completions: c("C/ATT", /pass/i), pass_att: (() => { for (const h of hit) { if (!/pass/i.test(h.g.name)) continue; const i = h.g.labels.indexOf("C/ATT"); if (i >= 0) return parseFloat(String(h.r.stats[i]).split("/")[1]); } return null; })(),
      ints: c("INT", /pass/i), rush_yds: ry, rush_att: c("CAR", /rush/i), rec_yds: cy, receptions: c("REC", /receiv/i), rush_rec_yds: ry == null && cy == null ? null : (ry || 0) + (cy || 0), anytime_td: rushTD + recTD }[stat];
  } else if (f === "hockey") {
    const G = c("G"), A = c("A");
    v = { goals: G, assists: A, points: sum(G, A), shots_on_goal: c(["SOG", "S"]), saves: c(["SV", "SAVES"], /goal/i), anytime_goal: G }[stat];
  } else if (f === "baseball") {
    const H = c("H", /bat/i), R = c("R", /bat/i), RBI = c("RBI", /bat/i);
    v = { hits: H, runs: R, rbis: RBI, home_run: c("HR", /bat/i), hits_runs_rbis: sum(H, R, RBI), strikeouts: c(["K", "SO"], /pitch/i), hits_allowed: c("H", /pitch/i), earned_runs: c("ER", /pitch/i) }[stat];
  } else if (f === "soccer") {
    v = { goals: c("G"), assists: c("A"), shots: c("SH"), shots_on_target: c("SOT"), saves: c("SV"), anytime_goal: c("G") }[stat];
  }
  return { found: true, value: v ?? null };
}
// one prop leg -> "W" / "L" / "P" (void: the player didn't play), or null (can't tell: settle by hand)
export function gradeProp(leg, players) {
  const p = leg?.prop; if (!p || !p.stat || PROP_STATS[p.stat]?.manual) return null;
  // either player ("DK Metcalf or Jaylen Warren" to score): wins if either does; loses only when every one played and
  // none did; nobody in the box score = void; one missing and the other didn't score = settle by hand
  const names = propPlayers(p.player);
  if (names.length > 1) {
    if (!PROP_STATS[p.stat].yes || p.line != null) return null;
    const v = names.map(n => statValue(leg.sport, p.stat, players, n));
    if (v.some(x => x.found && x.value >= 1)) return p.side === "no" ? "L" : "W";
    if (v.every(x => !x.found)) return "P";
    if (v.every(x => x.found && x.value != null)) return p.side === "no" ? "W" : "L";
    return null;
  }
  const sv = statValue(leg.sport, p.stat, players, p.player);
  if (!sv.found) return "P";                                    // not in the box score: books void a player who didn't play
  if (sv.value == null) return null;
  if (PROP_STATS[p.stat].yes && p.line == null) return (sv.value >= 1) === (p.side !== "no") ? "W" : "L";
  const L = Number(p.line); if (!Number.isFinite(L)) return null;
  if (sv.value === L) return "P";
  return (sv.value > L) === (p.side !== "under") ? "W" : "L";
}
