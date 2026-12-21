// The site's login check (Cloudflare Access): a login signed with a key Cloudflare rotated in after this copy of the
// server read the keys must still get in; an expired login gets the site's own "log in" answer (not a Kalshi error),
// and Kalshi's own answers are marked as Kalshi's.
import { build } from "esbuild";
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) pass++; else { fail++; console.log("  FAIL:", n, d === undefined ? "" : JSON.stringify(d).slice(0, 400)); } };
const root = join(dirname(fileURLToPath(import.meta.url)), ".."), out = join(mkdtempSync(join(tmpdir(), "bbacc-")), "api.mjs");
await build({ entryPoints: [join(root, "functions/api/[[path]].js")], bundle: true, platform: "neutral", format: "esm", outfile: out, logLevel: "error" });
const { onRequest } = await import(out);

const db = new DatabaseSync(":memory:");
const stmt = (sql, args = []) => ({ bind: (...a) => stmt(sql, a), first: async () => { const r = db.prepare(sql).get(...args); return r ? { ...r } : null; },
  all: async () => ({ results: db.prepare(sql).all(...args).map(r => ({ ...r })) }), run: async () => { db.prepare(sql).run(...args); return { success: true }; }, _run() { db.prepare(sql).run(...args); } });
const env = { DB: { prepare: sql => stmt(sql), batch: async list => { for (const s of list) s._run(); return []; } } };

// two Access signing keys: the server first sees only key A; Cloudflare then rotates to key B
const ISS = "https://bobbys.cloudflareaccess.com", subtle = crypto.subtle;
const mk = async kid => { const k = await subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]); return { kid, k, jwk: { ...(await subtle.exportKey("jwk", k.publicKey)), kid } }; };
const A = await mk("key-a"), B = await mk("key-b");
let published = [A.jwk], certReads = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  const u = String(url);
  if (u === `${ISS}/cdn-cgi/access/certs`) { certReads++; return new Response(JSON.stringify({ keys: published }), { status: 200 }); }
  if (u.startsWith("https://external-api.kalshi.com/")) return new Response(JSON.stringify({ error: { code: "INCORRECT_API_KEY_SIGNATURE", message: "bad signature" } }), { status: 401, headers: { date: new Date(Date.now() - 95e3).toUTCString() } });
  return realFetch(url, opts);
};
const b64u = buf => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const jwt = async (key, claims) => { const h = b64u(JSON.stringify({ alg: "RS256", kid: key.kid })), p = b64u(JSON.stringify(claims)); const sig = await subtle.sign("RSASSA-PKCS1-v1_5", key.k.privateKey, new TextEncoder().encode(`${h}.${p}`)); return `${h}.${p}.${b64u(sig)}`; };
const call = async (path, token, extra = {}) => { const r = await onRequest({ request: new Request(`https://site.test/api/${path.join("/")}`, { headers: token ? { cookie: `CF_Authorization=${token}`, ...extra } : extra }), env, params: { path }, waitUntil: () => {} }); return { status: r.status, body: await r.json().catch(() => null), headers: r.headers }; };
const claims = { iss: ISS, email: "Bobby@Example.com", exp: Math.floor(Date.now() / 1000) + 3600 };

// nothing pinned and no ACCESS_TEAM: refuse with a 503 that names the secret, and never pin from this unverified login
const OTHER = "https://evil.cloudflareaccess.com", pins = () => db.prepare("SELECT v FROM settings WHERE k='access_iss'").get();
const u0 = await call(["me"], await jwt(A, claims)), u1 = await call(["me"], await jwt(A, { ...claims, iss: OTHER }));
check("nothing pinned, no ACCESS_TEAM: a 503 that names ACCESS_TEAM, whoever's login it is", u0.status === 503 && u1.status === 503 && /ACCESS_TEAM/.test(u0.body?.error), [u0, u1]);
check("...and nothing is pinned from it", !pins());
db.prepare("INSERT INTO settings (k, v) VALUES ('access_iss', ?)").run(ISS);   // the live site: already pinned in D1
const f1 = await call(["me"], await jwt(A, { ...claims, iss: OTHER }));
check("a foreign Access team is turned away when the real one is pinned", f1.status === 401 && f1.body?.login === true, f1);
const r1 = await call(["me"], await jwt(A, claims));
check("login signed with the current key gets in", r1.status === 200, r1);
published = [B.jwk];                                         // Cloudflare rotates its signing key
const r2 = await call(["me"], await jwt(B, claims));
check("login signed with the rotated key still gets in (keys re-read)", r2.status === 200 && certReads === 2, { r2, certReads });
const r3 = await call(["me"], await jwt(B, claims));
check("the new keys are kept (no re-read every request)", r3.status === 200 && certReads === 2, certReads);
const r4 = await call(["me"], await jwt(A, claims));
check("a login signed with a retired key is turned away", r4.status === 401 && r4.body?.login === true, r4);
const r5 = await call(["me"], await jwt(B, { ...claims, exp: Math.floor(Date.now() / 1000) - 60 }));
check("an expired login gets the site's own answer, marked as the login", r5.status === 401 && r5.body?.login === true && !r5.headers.get("x-from-kalshi"), r5);
const r6 = await call(["kalshi", "live", "portfolio", "balance"], await jwt(B, claims), { "KALSHI-ACCESS-KEY": "k", "KALSHI-ACCESS-SIGNATURE": "s", "KALSHI-ACCESS-TIMESTAMP": "1" });
check("Kalshi's own 401 is marked as Kalshi's, with Kalshi's clock", r6.status === 401 && r6.headers.get("x-from-kalshi") === "1" && Date.parse(r6.headers.get("x-kalshi-date")) > 0, { s: r6.status, h: [...r6.headers] });

// ACCESS_TEAM (env) beats the pin; ACCESS_AUD must be in the token's aud
env.ACCESS_TEAM = "evil";
check("ACCESS_TEAM set: the other team's login is rejected", (await call(["me"], await jwt(B, claims))).status === 401);
env.ACCESS_TEAM = "bobbys";
check("ACCESS_TEAM as a bare team name accepts that team", (await call(["me"], await jwt(B, claims))).status === 200);
env.ACCESS_TEAM = "Bobbys.cloudflareaccess.com";
check("ACCESS_TEAM as the full host accepts that team", (await call(["me"], await jwt(B, claims))).status === 200);
env.ACCESS_AUD = "aud-1";
check("ACCESS_AUD set: a token without it is rejected", (await call(["me"], await jwt(B, claims))).status === 401);
check("ACCESS_AUD set: the wrong aud is rejected", (await call(["me"], await jwt(B, { ...claims, aud: ["aud-2"] }))).status === 401);
check("ACCESS_AUD set: the right aud (list or string) gets in", (await call(["me"], await jwt(B, { ...claims, aud: ["x", "aud-1"] }))).status === 200 && (await call(["me"], await jwt(B, { ...claims, aud: "aud-1" }))).status === 200);
delete env.ACCESS_TEAM; delete env.ACCESS_AUD;

console.log(`access: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
