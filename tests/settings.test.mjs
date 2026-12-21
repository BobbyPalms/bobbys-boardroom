// Engine settings: unknown keys, bad values and out-of-range values all fall back to the defaults.
import { ENGINE_SETTINGS, DEFAULTS, cleanSettings, changedSettings } from "../src/settings.js";
let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : (fail++, console.log("FAIL:", name)); };

check("defaults are the v7 numbers", DEFAULTS.minGap === 0.02 && DEFAULTS.maxGap === 0.10 && DEFAULTS.minBooks === 6 && DEFAULTS.clvMin === 50);
check("every default sits inside its range", Object.values(ENGINE_SETTINGS).every(s => s.def >= s.min && s.def <= s.max));
check("nothing in, defaults out", JSON.stringify(cleanSettings(null)) === JSON.stringify(DEFAULTS));
const c = cleanSettings({ minGap: 0.03, minBooks: "8", clvMin: 5000, maxGap: "x", evil: 1, stakeCap: null });
check("a good value is kept", c.minGap === 0.03);
check("a number sent as text is read", c.minBooks === 8);
check("out of range falls back", c.clvMin === 50);
check("not a number falls back", c.maxGap === 0.10);
check("null falls back", c.stakeCap === 1);
check("unknown keys are dropped", !("evil" in c));
check("minGap must stay under maxGap", (s => s.minGap < s.maxGap)(cleanSettings({ minGap: 0.06, maxGap: 0.05 })));
check("changed keys are listed", JSON.stringify(changedSettings(c)) === JSON.stringify(["minGap", "minBooks"]));

console.log(`settings: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
