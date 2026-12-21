// Before tracking: copy the owner's engine settings (saved from the hub into D1, table engine_settings) into
// data/settings.json, which the tracker and the site read. Any failure keeps the last file (or the defaults).
import { readFileSync, writeFileSync, existsSync } from "fs";
import { cleanSettings, changedSettings } from "../src/settings.js";
const { CF_TOKEN, CF_ACCOUNT } = process.env, NAME = "bobbys-boardroom-bets", OUT = "data/settings.json";

let prev = null;
try { prev = JSON.parse(readFileSync(OUT, "utf8")); } catch (_) { /* first run */ }

async function latestRow() {
  const base = `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT}/d1/database`;
  const cf = (url, opts = {}) => fetch(url, { ...opts, headers: { Authorization: `Bearer ${CF_TOKEN}`, "content-type": "application/json" } }).then(r => r.json());
  const list = await cf(`${base}?name=${NAME}`);
  const id = list.success && list.result.find(d => d.name === NAME)?.uuid;
  if (!id) throw new Error("bet slips database not found");
  // health line: the API refuses every login when no Access team is pinned and ACCESS_TEAM isn't set
  const pin = await cf(`${base}/${id}/query`, { method: "POST", body: JSON.stringify({ sql: "SELECT v FROM settings WHERE k='access_iss' AND v IS NOT NULL AND v != '' LIMIT 1" }) }).catch(() => null);
  const iss = pin?.success ? pin.result?.[0]?.results?.[0]?.v || "" : null, pinned = iss === null ? null : !!iss;
  // the pinned team, for the step that sets the ACCESS_TEAM Pages secret once (a team name is not secret: it's in the login URL)
  if (iss && process.env.RUNNER_TEMP) writeFileSync(`${process.env.RUNNER_TEMP}/access_team`, iss.replace(/^https:\/\//, "").replace(/\.cloudflareaccess\.com\/?$/, ""));
  console.log(pinned === false ? "::warning title=No Access team pinned::logins get 503 until the ACCESS_TEAM Pages secret is set" : `Access team pinned: ${pinned === null ? "unknown" : "yes"}`);
  const q = await cf(`${base}/${id}/query`, { method: "POST", body: JSON.stringify({ sql: "SELECT at, json FROM engine_settings ORDER BY id DESC LIMIT 1" }) });
  if (!q.success) {
    if (/no such table/i.test(q.errors?.[0]?.message || "")) return null;   // nothing saved from the hub yet
    throw new Error(q.errors?.[0]?.message || "query failed");
  }
  return q.result?.[0]?.results?.[0] || null;
}

let out;
try {
  if (!CF_TOKEN || !CF_ACCOUNT) throw new Error("no Cloudflare credentials in this run");
  const row = await latestRow();
  const s = cleanSettings(row ? JSON.parse(row.json) : null);
  out = { ...s, updated: row ? new Date(row.at).toISOString() : null, source: row ? "hub" : "defaults", pulled: new Date().toISOString() };
  console.log(`engine settings: ${row ? `from the hub, changed: ${changedSettings(s).join(", ") || "none"}` : "defaults (nothing saved yet)"}`);
} catch (e) {
  out = prev ? { ...prev, ...cleanSettings(prev), stale: e.message } : { ...cleanSettings(null), updated: null, source: "defaults", stale: e.message };
  console.log(`::warning title=Engine settings not pulled::${e.message}; using ${prev ? "the last pulled settings" : "the defaults"}`);
}
if (!existsSync("data")) throw new Error("run from the repo root");
writeFileSync(OUT, JSON.stringify(out, null, 1));
