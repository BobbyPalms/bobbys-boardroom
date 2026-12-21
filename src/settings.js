// Engine settings the owner can change from the hub (/hub). One list, read by the site, the tracker and the API.
// The hub saves to D1 (PUT /api/settings); the data job copies that into data/settings.json before tracking;
// the site and the tracker read data/settings.json. Anything missing or out of range falls back to the default.
// (Not the Elo SETTINGS in ratings.js.)
export const ENGINE_SETTINGS = {
  mlFloor:       { def: 0.30, min: 0.15, max: 0.50, step: 0.01, label: "Longshot floor (fair chance a moneyline side needs)" },
  minGap:        { def: 0.02, min: 0.01, max: 0.06, step: 0.005, label: "Smallest price gap that becomes a pick" },
  maxGap:        { def: 0.10, min: 0.05, max: 0.20, step: 0.01, label: "Largest believable gap (bigger is a bad listing)" },
  minBooks:      { def: 6, min: 3, max: 12, step: 1, label: "Fresh books needed for a fair price" },
  minBooksSharp: { def: 4, min: 2, max: 10, step: 1, label: "Fresh books needed when Pinnacle or Circa is one" },
  modelTol:      { def: 0.02, min: 0, max: 0.10, step: 0.005, label: "How far below fair the model may sit" },
  clvMin:        { def: 50, min: 20, max: 300, step: 5, label: "Bets a market needs before it can go official" },
  stakeCap:      { def: 1, min: 0.25, max: 3, step: 0.25, label: "Most units on one pick" },
  bookFreshMin:  { def: 45, min: 10, max: 120, step: 5, label: "Minutes a book's price stays fresh" },
  liveEdge:      { def: 5, min: 2, max: 20, step: 1, label: "Points a live edge needs to be logged" },
};

export const DEFAULTS = Object.fromEntries(Object.entries(ENGINE_SETTINGS).map(([k, s]) => [k, s.def]));

// Keep only known keys with finite values inside their range; everything else takes the default.
export function cleanSettings(raw) {
  const out = { ...DEFAULTS };
  if (!raw || typeof raw !== "object") return out;
  for (const [k, s] of Object.entries(ENGINE_SETTINGS)) {
    const v = Number(raw[k]);
    if (raw[k] !== null && raw[k] !== "" && Number.isFinite(v) && v >= s.min && v <= s.max) out[k] = v;
  }
  if (out.minGap >= out.maxGap) { out.minGap = DEFAULTS.minGap; out.maxGap = DEFAULTS.maxGap; }
  return out;
}

// Which keys differ from the default (for the hub and the logs).
export const changedSettings = s => Object.keys(ENGINE_SETTINGS).filter(k => s[k] !== DEFAULTS[k]);
