// MATCHUPS AND MISMATCHES: unit against unit, for the rundown. Display only: nothing here feeds the engine.
// The data job pulls every team's season stats from ESPN (offense and, where ESPN has it, what the team allows),
// ranks each number across the league (data/matchups/<SPORT>.json), and the page lines up one side's offense against
// the other side's defense, unit by unit: football's run game against the run defense, protection against the pass
// rush, basketball's ball security against a defense that takes it away, hockey's power play against the penalty kill...
// It also reads each team's identity (how it plays: run-first, up-tempo, lives behind the arc, possession side...).

export const MU_FAMILY = { NFL: "foot", CFB: "foot", NBA: "basket", WNBA: "basket", CBB: "basket", CBBW: "basket", NHL: "hockey", Soccer: "soccer", MLB: "base" };
export const MU_SOCCER = ["eng.1", "esp.1", "ger.1", "ita.1", "fra.1", "usa.1", "mex.1"];

// where each sport's numbers come from: ESPN's site API (football, baseball: offense + opponent) or its core API
// (basketball, hockey, soccer: pace, rates, special teams, xG)
const SITE = "https://site.api.espn.com/apis/site/v2/sports", CORE = "https://sports.core.api.espn.com/v2/sports";
const SPORT_PATH = { foot: "football", basket: "basketball", hockey: "hockey", soccer: "soccer", base: "baseball" };
export function statsUrl(sport, league, id, season) {
  const fam = MU_FAMILY[sport], sp = SPORT_PATH[fam];
  if (fam === "foot") return `${SITE}/${sp}/${league}/teams/${id}/statistics`;
  if (fam === "base") return `${SITE}/${sp}/${league}/teams/${id}/statistics?season=${season?.year || ""}&seasontype=2`;
  return `${CORE}/${sp}/leagues/${league}/seasons/${season?.year}/types/${fam === "soccer" ? 1 : 2}/teams/${id}/statistics`;   // always the regular season (an offseason or playoff season type would be empty or thin)
}
export const seasonUrl = (sport, league, id) => `${SITE}/${SPORT_PATH[MU_FAMILY[sport]]}/${league}/teams/${id}/statistics`;

// ESPN categories -> { "cat.stat": value }
const flat = cats => { const o = {}; for (const c of cats || []) for (const s of c.stats || []) { const v = Number(s.value); if (Number.isFinite(v) && o[`${c.name}.${s.name}`] === undefined) o[`${c.name}.${s.name}`] = v; } return o; };
const div = (a, b) => (Number.isFinite(a) && Number.isFinite(b) && b > 0 ? a / b : null);
const per = (x, gp) => div(x, gp);
const pc = v => (Number.isFinite(v) ? (v <= 1 ? v * 100 : v) : null);

// one team's raw ESPN answer -> { gp, m: { metric: value } }
export function extract(sport, j) {
  const fam = MU_FAMILY[sport];
  if (fam === "foot") {
    const s = flat(j?.results?.stats?.categories), o = flat(Array.isArray(j?.results?.opponent) ? j.results.opponent : j?.results?.opponent?.categories);
    const gp = s["passing.teamGamesPlayed"] || s["general.gamesPlayed"] || null;
    const drop = (x) => (x["passing.passingAttempts"] || 0) + (x["passing.sacks"] || 0);
    const m = {
      ppg: s["scoring.totalPointsPerGame"], ypp: div(s["rushing.totalYards"], s["rushing.totalOffensivePlays"]),
      rushYpg: s["rushing.rushingYardsPerGame"], ypc: s["rushing.yardsPerRushAttempt"], passYpg: s["passing.netPassingYardsPerGame"], ypa: s["passing.yardsPerPassAttempt"], cmp: s["passing.completionPct"],
      sackRate: div(s["passing.sacks"] * 100, drop(s)), third: s["miscellaneous.thirdDownConvPct"], give: per(s["miscellaneous.totalGiveaways"], gp),
      runRate: div((s["rushing.rushingAttempts"] || 0) * 100, (s["rushing.rushingAttempts"] || 0) + drop(s)), plays: per(s["rushing.totalOffensivePlays"], gp),
      top: div(s["miscellaneous.possessionTimeSeconds"], gp * 60), penYds: per(s["miscellaneous.totalPenaltyYards"], gp),
      ppgA: o["scoring.totalPointsPerGame"], yppA: div(o["rushing.totalYards"], o["rushing.totalOffensivePlays"]), rushYpgA: o["rushing.rushingYardsPerGame"], ypcA: o["rushing.yardsPerRushAttempt"],
      passYpgA: o["passing.netPassingYardsPerGame"], ypaA: o["passing.yardsPerPassAttempt"], cmpA: o["passing.completionPct"],
      pressure: div(o["passing.sacks"] * 100, drop(o)), thirdA: o["miscellaneous.thirdDownConvPct"], take: per(s["miscellaneous.totalTakeaways"], gp),
    };
    return { gp, m: clean(m) };
  }
  if (fam === "basket") {
    const s = flat(j?.splits?.categories), gp = s["general.gamesPlayed"] || null;
    const fga = s["offensive.avgFieldGoalsAttempted"];
    const m = {
      ppg: s["offensive.avgPoints"], pace: s["offensive.paceFactor"], efg: s["offensive.effectiveFGPct"], ts: s["offensive.trueShootingPct"],
      ortg: s["offensive.pointsPerEstimatedPossessions"] ? s["offensive.pointsPerEstimatedPossessions"] * 100 : null,
      threeRate: div(s["offensive.avgThreePointFieldGoalsAttempted"] * 100, fga), threePct: s["offensive.threePointFieldGoalPct"] ?? s["offensive.threePointPct"],
      ftRate: div(s["offensive.avgFreeThrowsAttempted"] * 100, fga), tov: s["offensive.turnoverRatio"], orb: s["offensive.offReboundRate"] || pc(s["offensive.offensiveReboundPct"]),
      paint: per(s["offensive.pointsInPaint"], gp), fast: per(s["offensive.fastBreakPoints"], gp), ast: s["offensive.assistRatio"],
      stl: s["defensive.avgSteals"], blk: s["defensive.avgBlocks"], drb: s["defensive.avgDefensiveRebounds"], fouls: s["general.avgFouls"],
    };   // points allowed: ESPN's stats page has none for basketball, so the data job adds it from the standings (withHistory)
    return { gp, m: clean(m) };
  }
  if (fam === "hockey") {
    const s = flat(j?.splits?.categories), gp = s["general.games"] || s["general.teamGamesPlayed"] || null;
    const m = {
      gpg: s["offensive.avgGoals"] ?? per(s["offensive.goals"], gp), shots: s["offensive.avgShots"] ?? per(s["offensive.shotsTotal"], gp), shPct: s["offensive.shootingPct"],
      pp: s["offensive.powerPlayPct"], ppOpp: per(s["offensive.powerPlayOpportunities"], gp), fo: s["offensive.faceoffPercent"],
      gaa: s["defensive.avgGoalsAgainst"], shotsA: s["defensive.avgShotsAgainst"] ?? per(s["defensive.shotsAgainst"], gp), sv: pc(s["defensive.savePct"]), pk: s["defensive.penaltyKillPct"],
      shortH: per(s["defensive.timesShortHanded"], gp), blocks: per(s["defensive.blockedShots"], gp), hits: per(s["defensive.hits"], gp), takes: per(s["defensive.takeaways"], gp),
      pim: per(s["penalties.penaltyMinutes"], gp),
    };
    return { gp, m: clean(m) };
  }
  if (fam === "soccer") {
    const s = flat(j?.splits?.categories), gp = s["general.appearances"] || null;
    const sot = s["goalKeeping.saves"] != null && s["goalKeeping.goalsConceded"] != null ? s["goalKeeping.saves"] + s["goalKeeping.goalsConceded"] : null;
    const m = {
      gpg: s["offensive.avgGoals"] ?? per(s["offensive.totalGoals"], gp), xg: s["offensive.avgExpectedGoals"], shots: per(s["offensive.totalShots"], gp), sot: per(s["offensive.shotsOnTarget"], gp),
      poss: s["offensive.possessionPct"], pass: pc(s["general.passPct"]), crosses: per(s["offensive.totalCrosses"], gp), chances: s["offensive.avgBigChanceCreated"], conv: pc(s["offensive.goalConversion"]),
      ga: s["goalKeeping.avgGoalsConceded"] ?? per(s["goalKeeping.goalsConceded"], gp), xga: s["goalKeeping.avgExpectedGoalsConceded"], shotsF: per(s["goalKeeping.shotsFaced"], gp),
      savePct: sot ? s["goalKeeping.saves"] * 100 / sot : null, cs: div((s["goalKeeping.cleanSheet"] || 0) * 100, gp), tackles: per(s["defensive.totalTackles"], gp), intc: per(s["defensive.interceptions"], gp),
      fouls: per(s["general.foulsCommitted"], gp), cards: per(s["general.yellowCards"], gp),
    };
    return { gp, m: clean(m) };
  }
  if (fam === "base") {
    const s = flat(j?.results?.stats?.categories), gp = s["batting.teamGamesPlayed"] || null, ip = s["pitching.innings"];
    const m = {
      rpg: per(s["batting.runs"], gp), ops: s["batting.OPS"], hr: per(s["batting.homeRuns"], gp), kRate: div(s["batting.strikeouts"] * 100, s["batting.plateAppearances"]),
      bbRate: pc(s["batting.walksPerPlateAppearance"]), iso: s["batting.isolatedPower"], sb: per(s["batting.stolenBases"], gp),
      rapg: per(s["pitching.runs"], gp), era: s["pitching.ERA"], whip: s["pitching.WHIP"], k9: s["pitching.strikeoutsPerNineInnings"], bb9: div(s["pitching.walks"] * 9, ip), hr9: div(s["pitching.homeRuns"] * 9, ip), oppOps: s["pitching.opponentOPS"], fld: pc(s["fielding.fieldingPct"]),
    };
    return { gp, m: clean(m) };
  }
  return { gp: null, m: {} };
}
// standings numbers (data/history rows: [year, games, scored a game, allowed a game, league avg, league, abbr]) fill
// what ESPN's stats page lacks: basketball's points allowed; every team gets its abbreviation
export function withHistory(sport, t, row) {
  if (!t || !row) return t;
  const fam = MU_FAMILY[sport];
  if (fam === "basket") { if (!Number.isFinite(t.m.ppg) && Number.isFinite(row[2])) t.m.ppg = row[2]; if (Number.isFinite(row[3])) t.m.ppgA = row[3]; }
  if (row[6]) t.abbr = row[6];
  return t;
}
const clean = m => Object.fromEntries(Object.entries(m).filter(([, v]) => Number.isFinite(v)));

// every metric: label, how it's shown, and which way is better for the team that owns it (1 = higher, -1 = lower,
// 0 = a style, neither better nor worse)
const F1 = v => v.toFixed(1), F0 = v => v.toFixed(0), P1 = v => `${v.toFixed(1)}%`, F2 = v => v.toFixed(2), F3 = v => v.toFixed(3).replace(/^0/, "");
export const METRICS = {
  foot: {
    ppg: ["points a game", F1, 1], ypp: ["yards a play", F2, 1], rushYpg: ["rushing yards a game", F1, 1], ypc: ["yards a carry", F2, 1], passYpg: ["passing yards a game", F1, 1], ypa: ["yards a pass", F2, 1],
    cmp: ["completion %", P1, 1], sackRate: ["sack rate allowed", P1, -1], third: ["3rd-down conversion", P1, 1], give: ["giveaways a game", F2, -1],
    runRate: ["of plays are runs", P1, 0], plays: ["plays a game", F1, 0], top: ["minutes of possession", F1, 0], penYds: ["penalty yards a game", F1, -1],
    ppgA: ["points allowed a game", F1, -1], yppA: ["yards a play allowed", F2, -1], rushYpgA: ["rushing yards allowed", F1, -1], ypcA: ["yards a carry allowed", F2, -1],
    passYpgA: ["passing yards allowed", F1, -1], ypaA: ["yards a pass allowed", F2, -1], cmpA: ["completion % allowed", P1, -1], pressure: ["sack rate", P1, 1], thirdA: ["3rd downs allowed", P1, -1], take: ["takeaways a game", F2, 1],
  },
  basket: {
    ppg: ["points a game", F1, 1], pace: ["possessions a game", F1, 0], efg: ["effective FG%", P1, 1], ts: ["true shooting %", P1, 1], ortg: ["points per 100 possessions", F1, 1],
    threeRate: ["of shots are 3s", P1, 0], threePct: ["3-point %", P1, 1], ftRate: ["free throws per 100 shots", F1, 1], tov: ["turnovers per 100 plays", F1, -1], orb: ["offensive rebound rate", P1, 1],
    paint: ["paint points a game", F1, 1], fast: ["fast-break points a game", F1, 1], ast: ["assist rate", F1, 1],
    ppgA: ["points allowed a game", F1, -1], stl: ["steals a game", F1, 1],
    // what opponents did against them, from every finished game's box score on file (allowedFromGames)
    drtg: ["points allowed per 100 possessions", F1, -1], efgA: ["effective FG% allowed", P1, -1], threePctA: ["3-point % allowed", P1, -1], threeRateA: ["of opponents' shots are 3s", P1, -1],
    tovForced: ["turnovers forced per 100 plays", F1, 1], orbA: ["offensive rebound rate allowed", P1, -1], ftRateA: ["free throws allowed per 100 shots", F1, -1],
    paintA: ["paint points allowed a game", F1, -1], fastA: ["fast-break points allowed a game", F1, -1], blk: ["blocks a game", F1, 1], drb: ["defensive rebounds a game", F1, 1], fouls: ["fouls a game", F1, -1],
  },
  hockey: {
    gpg: ["goals a game", F2, 1], shots: ["shots a game", F1, 1], shPct: ["shooting %", P1, 1], pp: ["power play %", P1, 1], ppOpp: ["power plays a game", F2, 1], fo: ["faceoff %", P1, 1],
    gaa: ["goals allowed a game", F2, -1], shotsA: ["shots allowed a game", F1, -1], sv: ["save %", v => `${v.toFixed(1)}%`, 1], pk: ["penalty kill %", P1, 1], shortH: ["times shorthanded a game", F2, -1],
    blocks: ["blocked shots a game", F1, 0], hits: ["hits a game", F1, 0], takes: ["takeaways a game", F1, 1], pim: ["penalty minutes a game", F1, -1],
  },
  soccer: {
    gpg: ["goals a game", F2, 1], xg: ["expected goals a game", F2, 1], shots: ["shots a game", F1, 1], sot: ["shots on target a game", F1, 1], poss: ["possession", P1, 0], pass: ["pass accuracy", P1, 1],
    crosses: ["crosses a game", F1, 0], chances: ["big chances a game", F2, 1], conv: ["of shots scored", P1, 1],
    ga: ["goals conceded a game", F2, -1], xga: ["expected goals conceded", F2, -1], shotsF: ["shots faced a game", F1, -1], savePct: ["save %", P1, 1], cs: ["clean-sheet rate", P1, 1],
    tackles: ["tackles a game", F1, 0], intc: ["interceptions a game", F1, 1], fouls: ["fouls a game", F1, -1], cards: ["yellow cards a game", F2, -1],
    passA: ["pass accuracy allowed", P1, -1], sotA: ["shots on target allowed a game", F1, -1], possA: ["possession allowed", P1, -1], cornersA: ["corners allowed a game", F1, -1],
  },
  base: {
    rpg: ["runs a game", F2, 1], ops: ["OPS", F3, 1], hr: ["home runs a game", F2, 1], kRate: ["strikeout rate", P1, -1], bbRate: ["walk rate", P1, 1], iso: ["isolated power", F3, 1], sb: ["steals a game", F2, 0],
    rapg: ["runs allowed a game", F2, -1], era: ["ERA", F2, -1], whip: ["WHIP", F2, -1], k9: ["strikeouts per 9", F1, 1], bb9: ["walks per 9", F2, -1], hr9: ["home runs allowed per 9", F2, -1], oppOps: ["OPS allowed", F3, -1], fld: ["fielding %", v => `${v.toFixed(1)}%`, 1],
  },
};

// rank every metric across a league: rank 1 = best for the team (most for a style metric)
export function rankLeague(teams, fam) {
  const M = METRICS[fam], keys = Object.keys(M), avg = {}, n = {};
  for (const k of keys) {
    const rows = Object.entries(teams).filter(([, t]) => Number.isFinite(t.m?.[k]));
    if (!rows.length) continue;
    const dir = M[k][2] || 1;
    rows.sort((a, b) => dir * (b[1].m[k] - a[1].m[k]));
    let prev = null, r = 0;
    rows.forEach(([id, t], i) => { if (prev == null || t.m[k] !== prev) { r = i + 1; prev = t.m[k]; } (t.r = t.r || {})[k] = r; });
    avg[k] = rows.reduce((s, [, t]) => s + t.m[k], 0) / rows.length; n[k] = rows.length;
  }
  return { avg, n };
}

// the units each sport lines up: [label, offense metric (the attacking side), defense metric (the other side), extra
// offense / defense metrics shown alongside]
export const UNITS = {
  foot: [["Scoring", "ppg", "ppgA"], ["Yards a play", "ypp", "yppA"], ["Run game", "ypc", "ypcA", "rushYpg", "rushYpgA"], ["Pass game", "ypa", "ypaA", "passYpg", "passYpgA"],
    ["Protection vs pass rush", "sackRate", "pressure"], ["Third downs", "third", "thirdA"], ["Ball security vs takeaways", "give", "take"]],
  basket: [["Scoring efficiency vs defense", "ortg|ppg", "drtg|ppgA"], ["Shot making vs shot defense", "efg", "efgA"], ["3-point shooting vs 3-point defense", "threePct", "threePctA"],
    ["Ball security vs pressure", "tov", "tovForced|stl"], ["Offensive glass vs defensive glass", "orb", "orbA|drb"], ["Paint scoring vs rim protection", "paint", "paintA|blk", null, "blk"],
    ["Transition vs getting back", "fast", "fastA"], ["Getting to the line vs fouling", "ftRate", "ftRateA|fouls"]],
  hockey: [["Scoring vs goals allowed", "gpg", "gaa"], ["Shot volume vs shots allowed", "shots", "shotsA"], ["Finishing vs goaltending", "shPct", "sv"], ["Power play vs penalty kill", "pp", "pk"], ["Drawing penalties vs discipline", "ppOpp", "shortH"]],
  soccer: [["Scoring vs conceding", "gpg", "ga"], ["Chance quality (xG)", "xg", "xga"], ["Shot volume vs shots faced", "shots", "shotsF"], ["Shots on target vs allowed", "sot", "sotA"], ["Finishing vs the keeper", "conv", "savePct"],
    ["Passing vs pressing", "pass", "passA"]],
  base: [["Hitting vs pitching (OPS)", "ops", "oppOps"], ["Scoring vs runs allowed", "rpg", "rapg"], ["Power vs home runs allowed", "hr", "hr9"], ["Contact vs strikeout stuff", "kRate", "k9"], ["Patience vs control", "bbRate", "bb9"]],
};
// head to head on the same skill (both teams' own number)
export const DUELS = { basket: [["Tempo", "pace"]], hockey: [["Faceoffs", "fo"]], soccer: [["Possession", "poss"]], foot: [["Tempo (plays a game)", "plays"]], base: [] };

// how a team plays, from where its numbers rank (top / bottom fifth of the league)
const IDENT = {
  foot: { off: [["runRate", "run-first", "pass-first"], ["plays", "up-tempo", "slow, ball-control pace"], ["ypa", "pushes the ball downfield", null], ["ypc", "runs the ball well", "struggles to run it"], ["sackRate", "protects the passer", "leaky protection"], ["third", "sustains drives on 3rd down", "stalls on 3rd down"], ["give", "takes care of the ball", "turnover-prone"]],
    def: [["ypcA", "stout against the run", "soft against the run"], ["ypaA", "tight in coverage", "vulnerable through the air"], ["pressure", "gets after the quarterback", "little pass rush"], ["take", "takes the ball away", "few takeaways"], ["thirdA", "gets off the field on 3rd down", "can't get off the field on 3rd down"]] },
  basket: { off: [["pace", "plays fast", "plays slow"], ["threeRate", "lives behind the arc", "few 3s, works inside"], ["paint", "attacks the paint", null], ["fast", "runs in transition", null], ["orb", "crashes the offensive glass", null], ["tov", "takes care of the ball", "careless with the ball"], ["ftRate", "gets to the line", "rarely gets to the line"], ["efg", "efficient shooting", "inefficient shooting"]],
    def: [["drtg", "elite defense", "leaky defense"], ["efgA", "contests every shot", "gives up good looks"], ["threePctA", "runs shooters off the 3-point line", "gets burned from 3"], ["tovForced", "forces turnovers", "rarely forces turnovers"],
      ["stl", "ball-hawking defense", null], ["blk", "protects the rim", null], ["orbA|drb", "owns the defensive glass", "gives up second chances"], ["ftRateA|fouls", "defends without fouling", "fouls a lot"]] },
  hockey: { off: [["shots", "high shot volume", "low shot volume"], ["pp", "dangerous power play", "weak power play"], ["fo", "wins faceoffs", "loses faceoffs"], ["shPct", "finishes chances", null]],
    def: [["pk", "strong penalty kill", "leaky penalty kill"], ["sv", "hot goaltending", "shaky goaltending"], ["shotsA", "limits shots", "gives up shots"], ["hits", "plays physical", null], ["pim", "disciplined", "takes penalties"]] },
  soccer: { off: [["poss", "keeps the ball", "plays on the counter"], ["xg", "creates quality chances", "struggles to create"], ["crosses", "attacks wide with crosses", null], ["conv", "clinical finishing", "wasteful finishing"]],
    def: [["xga", "tight defensively", "concedes good chances"], ["cs", "keeps clean sheets", null], ["passA", "presses high (opponents struggle to pass)", "lets opponents play through them"], ["intc", "reads and intercepts", null], ["cards", "disciplined", "picks up cards"]] },
  base: { off: [["hr", "hits for power", "little power"], ["kRate", "puts the ball in play", "strikes out a lot"], ["bbRate", "patient at the plate", "free swingers"], ["sb", "runs on the bases", null]],
    def: [["k9", "strikeout staff", "pitch-to-contact staff"], ["bb9", "throws strikes", "walks too many"], ["hr9", "keeps it in the park", "homer-prone"], ["fld", "sure-handed defense", "error-prone defense"]] },
};

const ord = n => { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
// one side's metric as shown: value, rank among n teams
function cell(fam, team, key, file) {
  if (key && key.includes("|")) { for (const k of key.split("|")) { const c = cell(fam, team, k, file); if (c) return c; } return null; }
  const M = METRICS[fam][key], v = team?.m?.[key];
  if (!M || !Number.isFinite(v)) return null;
  const rank = team.r?.[key] ?? null, n = file?.n?.[key] ?? null;
  return { key, v, txt: `${M[1](v)} ${M[0]}`, val: M[1](v), label: M[0], rank, n, rankTxt: rank && n ? `${ord(rank)} of ${n}` : "" };
}
// one team's metric, ranked, straight from a matchups file (the roster view grades football's offensive line with it)
export function teamCell(sport, file, id, key, league = null) {
  const fam = MU_FAMILY[sport], F = file?.leagues ? file.leagues[league] || Object.values(file.leagues).find(L => L.teams?.[id]) : file;
  return fam && F?.teams?.[String(id)] ? cell(fam, F.teams[String(id)], key, F) : null;
}
const strength = c => (c && c.rank && c.n > 1 ? 1 - (c.rank - 1) / (c.n - 1) : null);   // 1 = best in the league, 0 = worst
const tagOf = e => (e >= 0.4 ? "big edge offense" : e >= 0.18 ? "edge offense" : e <= -0.4 ? "big edge defense" : e <= -0.18 ? "edge defense" : "even");

// style against scheme: what a team leans on, lined up with how the other side handles exactly that
// [style metric, "top" (leans into it) or "bottom" (leans away from it), the defense metric it runs into, what the lean is]
export const SCHEMES = {
  foot: [["runRate", "top", "ypcA", "leans on the run"], ["runRate", "bottom", "ypaA", "leans on the pass"], ["ypa", "top", "ypaA", "throws downfield"], ["sackRate", "bottom", "pressure", "has leaky protection"], ["give", "bottom", "take", "turns it over"]],
  basket: [["threeRate", "top", "threePctA", "lives behind the arc"], ["paint", "top", "paintA|blk", "pounds the paint"], ["fast", "top", "fastA|stl", "runs in transition"], ["orb", "top", "orbA|drb", "crashes the glass"],
    ["tov", "bottom", "tovForced|stl", "gets loose with the ball"], ["ftRate", "top", "ftRateA|fouls", "lives at the line"]],
  hockey: [["shots", "top", "sv", "throws a lot of pucks on net"], ["pp", "top", "pk", "leans on its power play"], ["ppOpp", "top", "shortH", "draws a lot of penalties"]],
  soccer: [["poss", "top", "passA|intc", "dominates the ball"], ["poss", "bottom", "xga", "plays on the counter"], ["xg", "top", "xga", "creates quality chances"], ["sot", "top", "savePct", "tests the keeper often"]],
  base: [["hr", "top", "hr9", "hits for power"], ["kRate", "bottom", "k9", "strikes out a lot"], ["bbRate", "top", "bb9", "works walks"], ["ops", "top", "oppOps", "has a deep lineup"]],
};
const DEF_WORD = { foot: "defense", basket: "defense", hockey: "defense", soccer: "defense", base: "pitching" };
const unitName = label => label.split(" vs ")[0].replace(/\s*\(.*\)$/, "").toLowerCase();

// the whole matchup: unit rows both ways, head-to-head duels, each team's identity, style against scheme, and the
// biggest mismatches in words. file: data/matchups/<SPORT>.json (teams by ESPN id, ranked); names: { away, home }
export function matchupReport(sport, file, awayId, homeId, names = {}, league = null) {
  const fam = MU_FAMILY[sport];
  const F = file?.leagues ? file.leagues[league] || Object.values(file.leagues).find(L => L.teams?.[awayId] && L.teams?.[homeId]) : file;
  const A = F?.teams?.[String(awayId)], H = F?.teams?.[String(homeId)];
  if (!fam || !A || !H) return null;
  const nm = { away: names.away || A.abbr || "Away", home: names.home || H.abbr || "Home" };
  const units = [];
  for (const [att, off, def] of [["away", A, H], ["home", H, A]]) {
    for (const [label, ok, dk, ok2, dk2] of UNITS[fam]) {
      const o = cell(fam, off, ok, F), d = cell(fam, def, dk, F);
      if (!o || !d) continue;
      const so = strength(o), sd = strength(d), edge = so != null && sd != null ? so - sd : 0;
      const d2 = dk2 && dk2 !== d.key ? cell(fam, def, dk2, F) : null;
      units.push({ label, att, def: att === "away" ? "home" : "away", o, d, o2: ok2 ? cell(fam, off, ok2, F) : null, d2, edge, tag: tagOf(edge) });
    }
  }
  const duels = (DUELS[fam] || []).map(([label, k]) => { const a = cell(fam, A, k, F), h = cell(fam, H, k, F); return a && h ? { label, a, h, edge: (strength(a) ?? 0.5) - (strength(h) ?? 0.5) } : null; }).filter(Boolean);
  const identity = {}, schemes = [];
  for (const [side, T, O] of [["away", A, H], ["home", H, A]]) {
    const out = { off: [], def: [] };
    for (const part of ["off", "def"]) for (const [k, top, bottom] of IDENT[fam][part]) {
      const c = cell(fam, T, k, F); if (!c || !c.rank || !c.n || c.n < 5) continue;
      const q = (c.rank - 1) / (c.n - 1);
      if (q <= 0.2 && top) out[part].push(`${top} (${c.txt}, ${ord(c.rank)})`);
      else if (q >= 0.8 && bottom) out[part].push(`${bottom} (${c.txt}, ${ord(c.rank)} of ${c.n})`);
    }
    identity[side] = out;
    for (const [k, end, dk, lean] of SCHEMES[fam] || []) {
      const c = cell(fam, T, k, F), d = cell(fam, O, dk, F); if (!c || !d || !c.rank || c.n < 5) continue;
      const q = (c.rank - 1) / (c.n - 1); if (end === "top" ? q > 0.25 : q < 0.75) continue;
      const sd = strength(d), verdict = sd == null ? "" : sd >= 0.65 ? "strength on strength, a tough test" : sd <= 0.35 ? "right into a weakness, favors the offense" : "an average answer";
      const other = side === "away" ? "home" : "away";
      schemes.push({ side, k, lean, c, d, sd, verdict, txt: `${nm[side]} ${lean} (${c.txt}, ${ord(c.rank)} of ${c.n}) into ${nm[other]}'s ${d.txt} (${ord(d.rank)} of ${d.n})${verdict ? `: ${verdict}` : ""}.` });
    }
  }
  const big = units.filter(u => Math.abs(u.edge) >= 0.18).sort((a, b) => Math.abs(b.edge) - Math.abs(a.edge)).slice(0, 4);
  const top = big.map(u => {
    const offNm = nm[u.att], defNm = nm[u.def], how = Math.abs(u.edge) >= 0.4 ? "big edge" : "edge";
    return u.edge > 0
      ? `${offNm}'s ${unitName(u.label)} (${u.o.txt}, ${ord(u.o.rank)}) vs ${defNm}'s ${u.d.txt} (${ord(u.d.rank)} of ${u.d.n}): ${how} ${offNm}.`
      : `${defNm}'s ${DEF_WORD[fam]} (${u.d.txt}, ${ord(u.d.rank)}) vs ${offNm}'s ${unitName(u.label)} (${u.o.txt}, ${ord(u.o.rank)} of ${u.o.n}): ${how} ${defNm}.`;
  });
  return { fam, nm, units, duels, identity, schemes, top, season: (file?.leagues ? F?.season : null) || file?.season || null, box: F?.box || file?.box || null, nA: { away: A.nA || 0, home: H.nA || 0 }, updated: file?.updated || null };
}

// ---- what opponents did against each team, from every finished game's box score on file (data/games/<SPORT>/*.json) ----
// ESPN's team stats pages have no "allowed" side for basketball or soccer; the box scores do: each game gives both teams'
// lines, so a team's opponents' shooting, turnovers, rebounding... add up game by game. games: archive rows
// ({ away: { id, score }, home: { id, score }, stats: [[label, away, home], ...] }). Returns { teamId: { n, m } }.
const made = v => { const m = String(v ?? "").match(/^(\d+)\s*-\s*(\d+)$/); return m ? [+m[1], +m[2]] : null; };
const numOf = v => { const x = parseFloat(String(v ?? "").replace("%", "")); return Number.isFinite(x) ? x : null; };
export function allowedFromGames(sport, games, minGames = 3) {
  const fam = MU_FAMILY[sport], acc = {};
  if (fam !== "basket" && fam !== "soccer") return {};
  for (const g of games || []) {
    const a = g?.away, h = g?.home, st = g?.stats;
    if (!a?.id || !h?.id || !Array.isArray(st) || !st.length) continue;
    const row = lab => st.find(r => r[0] === lab);
    for (const [me, opp, mi, oi] of [[a, h, 1, 2], [h, a, 2, 1]]) {
      const T = (acc[String(me.id)] = acc[String(me.id)] || { n: 0, s: {} }), S = T.s, add = (k, v) => { if (v != null && Number.isFinite(v)) S[k] = (S[k] || 0) + v; };
      if (fam === "basket") {
        const fg = made(row("FG")?.[oi]), tp = made(row("3PT")?.[oi]), ft = made(row("FT")?.[oi]);
        const oOrb = numOf(row("Offensive Rebounds")?.[oi]), myDrb = numOf(row("Defensive Rebounds")?.[mi]);
        const oTo = numOf((row("Total Turnovers") || row("Turnovers"))?.[oi]);
        if (!fg || !tp || !ft || oOrb == null || oTo == null || !Number.isFinite(Number(opp.score))) continue;
        T.n++;
        add("pts", Number(opp.score)); add("fgm", fg[0]); add("fga", fg[1]); add("tpm", tp[0]); add("tpa", tp[1]); add("fta", ft[1]);
        add("orb", oOrb); add("drb", myDrb); add("to", oTo); add("poss", fg[1] - oOrb + oTo + 0.44 * ft[1]);
        add("paint", numOf(row("Points in Paint")?.[oi])); add("fast", numOf(row("Fast Break Points")?.[oi])); add("gPaint", row("Points in Paint") ? 1 : 0); add("gFast", row("Fast Break Points") ? 1 : 0);
      } else {
        const acc_ = numOf(row("Accurate Passes")?.[oi]), pas = numOf(row("Passes")?.[oi]), sot = numOf(row("ON GOAL")?.[oi]), pos = numOf(row("Possession")?.[oi]), cor = numOf(row("Corner Kicks")?.[oi]);
        if (sot == null && pas == null) continue;
        T.n++;
        if (pas > 0) { add("acc", acc_); add("pas", pas); }
        add("sot", sot); add("gSot", sot != null ? 1 : 0); add("pos", pos); add("gPos", pos != null ? 1 : 0); add("cor", cor); add("gCor", cor != null ? 1 : 0);
      }
    }
  }
  const out = {};
  for (const [id, { n, s: S }] of Object.entries(acc)) {
    if (n < minGames) continue;
    const m = fam === "basket" ? {
      drtg: div(S.pts * 100, S.poss), efgA: div(((S.fgm || 0) + 0.5 * (S.tpm || 0)) * 100, S.fga), threePctA: div(S.tpm * 100, S.tpa), threeRateA: div(S.tpa * 100, S.fga),
      tovForced: div(S.to * 100, S.poss), orbA: div(S.orb * 100, (S.orb || 0) + (S.drb || 0)), ftRateA: div(S.fta * 100, S.fga),
      paintA: S.gPaint ? div(S.paint, S.gPaint) : null, fastA: S.gFast ? div(S.fast, S.gFast) : null,
    } : { passA: div(S.acc * 100, S.pas), sotA: S.gSot ? div(S.sot, S.gSot) : null, possA: S.gPos ? div(S.pos, S.gPos) : null, cornersA: S.gCor ? div(S.cor, S.gCor) : null };
    out[id] = { n, m: clean(m) };
  }
  return out;
}

// one league's file from every team's ESPN answer: [{ id, j (ESPN), row (standings row) }] -> { teams, n, avg }
const r4 = v => (Math.abs(v) >= 100 ? Math.round(v * 10) / 10 : Number(v.toPrecision(4)));
export function buildLeague(sport, entries, allowed = {}) {
  const fam = MU_FAMILY[sport], teams = {};
  for (const { id, j, row } of entries) {
    if (!j) continue;
    const t = withHistory(sport, extract(sport, j), row), al = allowed[String(id)];
    if (al) { Object.assign(t.m, al.m); t.nA = al.n; }
    if (!Object.keys(t.m).length) continue;
    t.m = Object.fromEntries(Object.entries(t.m).map(([k, v]) => [k, r4(v)]));
    teams[String(id)] = t;
  }
  const { avg, n } = rankLeague(teams, fam);
  return { teams, n, avg: Object.fromEntries(Object.entries(avg).map(([k, v]) => [k, r4(v)])) };
}
