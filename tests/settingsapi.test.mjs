// /api/settings (the owner's hub): GET and PUT, only for logins allowed to see the Practice tab; CSRF, size and range guards.
import { build } from "esbuild";
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) pass++; else { fail++; console.log("  FAIL:", n, d === undefined ? "" : JSON.stringify(d).slice(0, 500)); } };
const root = join(dirname(fileURLToPath(import.meta.url)), ".."), out = join(mkdtempSync(join(tmpdir(), "bbset-")), "api.mjs");
await build({ entryPoints: [join(root, "functions/api/[[path]].js")], bundle: true, platform: "neutral", format: "esm", outfile: out, logLevel: "error" });
const { onRequest } = await import(out);
const db = new DatabaseSync(":memory:");
const stmt = (sql, args = []) => ({ bind: (...a) => stmt(sql, a), first: async () => { const r = db.prepare(sql).get(...args); return r ? { ...r } : null; },
  all: async () => ({ results: db.prepare(sql).all(...args).map(r => ({ ...r })) }), run: async () => { db.prepare(sql).run(...args); return { success: true }; }, _run() { db.prepare(sql).run(...args); } });
const env = { DEV_LOGIN: "1", PRACTICE_VIEWERS: "owner@example.test", DB: { prepare: sql => stmt(sql), batch: async list => { for (const s of list) s._run(); return []; } } };
const OWNER = "owner@example.test";
const call = async (method, email, body, headers = {}) => {
  const h = { ...(email ? { "x-dev-email": email } : {}), ...headers };
  const init = { method, headers: h };
  if (body !== undefined) { init.body = typeof body === "string" ? body : JSON.stringify(body); if (!h["content-type"]) h["content-type"] = "application/json"; }
  const r = await onRequest({ request: new Request("https://site.test/api/settings", init), env, params: { path: ["settings"] }, waitUntil: () => {} });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const rows = () => db.prepare("SELECT * FROM engine_settings ORDER BY id").all();

const g0 = await call("GET", OWNER);
check("GET before any save: defaults, nothing changed, no update time", g0.status === 200 && g0.body.settings.minGap === 0.02 && g0.body.defaults.maxGap === 0.10 && g0.body.ranges.minBooks.max === 12 && !g0.body.changed.length && g0.body.updated === null && !g0.body.history.length, g0);
check("GET: a stranger and a logged-out request both get 404", (await call("GET", "x@example.test")).status === 404 && (await call("GET", null)).status === 404);
check("PUT: a stranger and a logged-out request get 404 and write nothing", (await call("PUT", "x@example.test", { settings: { minBooks: 7 } })).status === 404 && (await call("PUT", null, { settings: { minBooks: 7 } })).status === 404 && !rows().length);

const p1 = await call("PUT", OWNER, { settings: { minBooks: 7, minGap: 0.03 } });
check("PUT saves and returns the GET shape", p1.status === 200 && p1.body.settings.minBooks === 7 && p1.body.settings.minGap === 0.03 && p1.body.changed.join() === "minGap,minBooks" && p1.body.updated > 0 && p1.body.history.length === 1, p1);
check("the row's `by` is a SHA-256 hash, never the email", rows().length === 1 && /^[0-9a-f]{64}$/.test(rows()[0].by) && !JSON.stringify(rows()).includes("example.test"), rows());
const p2 = await call("PUT", OWNER, { settings: { stakeCap: 2 } });
check("a later PUT keeps earlier values, newest row is current, history lists both", p2.body.settings.minBooks === 7 && p2.body.settings.stakeCap === 2 && p2.body.history.length === 2 && (await call("GET", OWNER)).body.settings.stakeCap === 2, p2);

const n = rows().length;
const bad1 = await call("PUT", OWNER, { settings: { nope: 1, minBooks: 99, maxGap: "0.1", stakeCap: null, liveEdge: 1e999 } });
check("bad input: 400 listing every bad key, nothing written, no clamping", bad1.status === 400 && ["nope", "minBooks", "maxGap", "stakeCap", "liveEdge"].every(k => bad1.body.error.includes(k)) && rows().length === n, bad1);
check("NaN-ish and non-object bodies are 400", (await call("PUT", OWNER, "{not json")).status === 400 && (await call("PUT", OWNER, { settings: [1] })).status === 400 && (await call("PUT", OWNER, {})).status === 400 && (await call("PUT", OWNER, { settings: { minBooks: "7" } })).status === 400);
const cross = await call("PUT", OWNER, { settings: { minBooks: 8 } }, { origin: "https://evil.test" });
check("CSRF: a different Origin is refused", cross.status === 403 && rows().length === n, cross);
check("the site's own Origin is fine", (await call("PUT", OWNER, { settings: { minBooks: 8 } }, { origin: "https://site.test" })).status === 200);
check("content-type must be application/json", (await call("PUT", OWNER, JSON.stringify({ settings: { minBooks: 9 } }), { "content-type": "text/plain" })).status === 415);
check("minGap at or above maxGap is refused", (await call("PUT", OWNER, { settings: { minGap: 0.06, maxGap: 0.05 } })).status === 400);
const big = await call("PUT", OWNER, { settings: { minBooks: 8 }, pad: "x".repeat(5000) });
check("a body over 4 KB is 413", big.status === 413, big);
const nProto = rows().length;
const pr = await call("PUT", OWNER, { settings: JSON.parse('{"__proto__":5,"constructor":1,"toString":2}') });
check("inherited keys (__proto__, constructor, toString) are refused and write nothing", pr.status === 400 && /__proto__|constructor/.test(pr.body.error) && rows().length === nProto, pr);
console.log(`settingsapi: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
