// npm test: parser + ratings tests (no network).
import { spawnSync } from "child_process";
let bad = 0;
for (const f of ["routes.test.mjs", "leagues.test.mjs", "ratings.test.mjs", "engine.test.mjs", "datajob.test.mjs", "tracker.test.mjs", "bets.test.mjs", "betsapi.test.mjs", "postgame.test.mjs", "drivers.test.mjs", "kalshi.test.mjs", "tennislive.test.mjs", "book.test.mjs", "legtrack.test.mjs", "power.test.mjs", "sportmenu.test.mjs", "livetrack.test.mjs", "v5.test.mjs", "blender.test.mjs", "overtime.test.mjs", "access.test.mjs", "matchups.test.mjs", "roster.test.mjs", "weather.test.mjs", "odds.test.mjs", "sharp.test.mjs", "v7.test.mjs", "outside.test.mjs", "practice.test.mjs", "tennis.test.mjs", "live.test.mjs", "ticket_fd.test.mjs", "trust.test.mjs", "settings.test.mjs", "settingsapi.test.mjs", "ledger.test.mjs"]) { const r = spawnSync(process.execPath, [new URL(f, import.meta.url).pathname], { stdio: "inherit" }); bad += r.status ? 1 : 0; }
process.exit(bad ? 1 : 0);
