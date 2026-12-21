// After tracking: write data/hub.json, the feed the agent hub (/hub) draws from. It holds only what the site already
// shows or GitHub already makes public: the data job's recent runs, commits signed by upgrade agents (an "Agent:" trailer),
// the closing-line proof per market, alert counts, the books feed's freshness and the engine settings in force.
import { readFileSync, writeFileSync } from "fs";
import { DEFAULTS } from "../src/settings.js";
const REPO = process.env.GITHUB_REPOSITORY || "BobbyPalms/bobbys-boardroom", TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
const readJ = p => { try { return JSON.parse(readFileSync(p, "utf8")); } catch (_) { return null; } };
const gh = async path => {
  const r = await fetch(`https://api.github.com/repos/${REPO}/${path}`, { headers: { accept: "application/vnd.github+json", "user-agent": "bobbys-boardroom-data-job/1.0", ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}) } });
  if (!r.ok) throw new Error(`GitHub ${path.split("?")[0]}: HTTP ${r.status}`);
  return r.json();
};
const notes = [];

// the data job's own runs (the "Data Bot")
let runs = [];
try {
  const j = await gh("actions/workflows/site.yml/runs?per_page=60");
  runs = j.workflow_runs.map(r => ({ n: r.run_number, status: r.status, ok: r.conclusion === "success", conclusion: r.conclusion, event: r.event,
    started: r.run_started_at || r.created_at, mins: r.updated_at && r.run_started_at ? Math.round((Date.parse(r.updated_at) - Date.parse(r.run_started_at)) / 6e3) / 10 : null }));
} catch (e) { notes.push(e.message); }

// upgrade agents: commits with an "Agent: <name>" trailer; data snapshots count for the Data Bot
// The data bot commits every run, so agents' work is looked up by the code folders it touches (the bot never does).
let crew = {}, snapshots = 0;
try {
  snapshots = (await gh("commits?per_page=100")).filter(c => /^data snapshot/.test(c.commit.message)).length;
  const seen = new Set();
  for (const path of ["src", "scripts", "tests", "hub", "functions", ".github", "AGENTS.md"]) for (const c of await gh(`commits?per_page=100&path=${path}`)) {
    const msg = c.commit.message, who = msg.match(/^Agent:\s*(.+)$/m)?.[1]?.trim();
    if (!who || seen.has(c.sha)) continue;
    seen.add(c.sha);
    (crew[who] ||= []).push({ sha: c.sha.slice(0, 9), at: c.commit.author?.date || c.commit.committer?.date, subject: msg.split("\n")[0].slice(0, 140) });
  }
  for (const cs of Object.values(crew)) cs.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
} catch (e) { notes.push(e.message); }

// the closing-line proof per sport x market (v7), from the tracker's learned file
const L = readJ("data/learned.json"), S = { ...DEFAULTS, ...(readJ("data/settings.json") || {}) };
const quests = [];
for (const [sport, s] of Object.entries(L?.sports || {})) for (const [market, q] of Object.entries(s?.clv7 || {})) {
  if (market === "all" || !q?.n) continue;
  const lo95 = q.lo95 ?? (q.se != null ? q.mean - 1.645 * q.se : null);
  quests.push({ sport, market, n: q.n, need: S.clvMin, mean: q.mean, lo95, beat: q.beat ?? null,
    proven: q.proven ?? (q.n >= S.clvMin && q.mean >= 0 && lo95 > 0) });
}
quests.sort((a, b) => b.n - a.n);

// alerts and the free books feed
const A = readJ("data/alerts.json"), AN = readJ("data/odds/an.json");
const lastPull = Object.values(AN?.last || {}).sort().pop() || null;
const graded = Object.values(L?.stats || {}).reduce((t, x) => t + (x?.graded || 0), 0);

writeFileSync("data/hub.json", JSON.stringify({
  built: new Date().toISOString(), repo: REPO, run: process.env.GITHUB_RUN_NUMBER ? +process.env.GITHUB_RUN_NUMBER : null,
  runs, crew, snapshots, quests, graded, learned: L?.updated || null,
  alerts: A ? { updated: A.updated, gaps: A.stale?.length || 0, practice: A.practice?.length || 0, official: A.picks?.length || 0, news: A.news?.length || 0, staleFeeds: (A.feed || []).map(f => f.sport) } : null,
  books: { lastPull },
  settings: S, notes,
}));
console.log(`hub feed: ${runs.length} runs, ${Object.keys(crew).length} agents, ${quests.length} markets${notes.length ? `; ${notes.join("; ")}` : ""}`);
