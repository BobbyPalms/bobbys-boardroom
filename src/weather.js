// GAME-TIME WEATHER from the National Weather Service (api.weather.gov) for every outdoor game in the US.
// ESPN's scoreboard only carries a temperature and a one-word condition (no wind at all), so the data job asks the NWS:
//   /points/{lat},{lon}            -> the venue's forecast grid, its hourly forecast, raw grid data and nearby stations
//   /gridpoints/{wfo}/{x},{y}/forecast/hourly -> temperature, wind, chance of rain/snow, sky, humidity hour by hour
//   /gridpoints/{wfo}/{x},{y}      -> raw grid: wind gusts, rain and snow amounts, feels-like temperature
//   /alerts/active?point=lat,lon   -> active warnings and advisories (wind, winter storm, heat, thunderstorm...)
//   /gridpoints/.../stations + /stations/{id}/observations/latest -> what it is right now (games under way)
// Venues are placed once (OpenStreetMap's geocoder, cached in data/weather/venues.json with their NWS grid).
// The result for each game (data/weather/<SPORT>.json, by ESPN event id) takes the place of ESPN's reading in the
// engine's existing weather factor: same factor, real numbers.

export const NWS = "https://api.weather.gov";
export const WEATHER_SPORTS = ["NFL", "CFB", "MLB", "Soccer"];
const US = /^(usa|us|united states|united states of america)$/i;

// ESPN board -> the outdoor US games on it: [{ id, date, state, venue: { id, name, city, state, zip, country } }]
export function outdoorGames(j) {
  const out = [];
  for (const ev of j?.events || []) {
    const c = ev.competitions?.[0], v = c?.venue;
    if (!v || v.indoor === true) continue;
    const ad = v.address || {}, country = ad.country || (ad.state && /^[A-Z]{2}$/.test(ad.state) ? "USA" : "");
    if (!US.test(String(country).trim())) continue;
    out.push({ id: String(ev.id), date: ev.date, state: c.status?.type?.state || ev.status?.type?.state || "pre",
      venue: { id: String(v.id || v.fullName || ""), name: v.fullName || "", city: ad.city || "", state: ad.state || "", zip: ad.zipCode || "" } });
  }
  return out;
}
// where to look a venue up (most precise first)
export const geoQueries = v => [v.name && v.city ? `${v.name}, ${v.city}, ${v.state}` : null, v.zip ? `zip:${v.zip}` : null, v.city ? `${v.city}, ${v.state}, USA` : null].filter(Boolean);
export const nominatimUrl = q => q.startsWith("zip:") ? `https://nominatim.openstreetmap.org/search?postalcode=${encodeURIComponent(q.slice(4))}&country=us&format=json&limit=1`
  : `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&countrycodes=us&format=json&limit=1`;

// "/points" -> the grid a venue sits in
export function parsePoint(j) {
  const p = j?.properties;
  if (!p?.forecastHourly) return null;
  return { hourly: p.forecastHourly, grid: p.forecastGridData, stations: p.observationStations, office: p.gridId, x: p.gridX, y: p.gridY, tz: p.timeZone || null };
}

const mph = s => { const m = String(s || "").match(/(\d+)(?:\s*to\s*(\d+))?\s*mph/i); return m ? Number(m[2] || m[1]) : null; };   // "5 to 10 mph" -> 10 (the top of the range)
const F = c => (c == null ? null : Math.round(c * 9 / 5 + 32));
const kmhToMph = k => (k == null ? null : Math.round(k / 1.609));
const iso = d => Date.parse(d);
// "2026-11-30T12:00:00+00:00/PT3H" -> [start ms, end ms]
export function interval(validTime) {
  const [a, dur] = String(validTime || "").split("/"), s = iso(a);
  const m = String(dur || "").match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/);
  const ms = m ? ((+m[1] || 0) * 24 * 3600e3 + (+m[2] || 0) * 3600e3 + (+m[3] || 0) * 60e3) : 3600e3;
  return [s, s + (ms || 3600e3)];
}
// the hours a game is played: from the start for `hours` hours
export const gameWindow = (date, hours) => [iso(date), iso(date) + hours * 3600e3];
export const GAME_HOURS = { NFL: 3.25, CFB: 3.5, MLB: 3, Soccer: 2 };

// hourly forecast -> the game's hours: worst wind, coldest/hottest temperature, highest chance of rain or snow
export function hourlyFor(j, [t0, t1]) {
  const ps = (j?.properties?.periods || []).filter(p => iso(p.endTime) > t0 && iso(p.startTime) < t1);
  if (!ps.length) return null;
  const first = ps[0], temps = ps.map(p => (p.temperatureUnit === "C" ? F(p.temperature) : p.temperature)).filter(Number.isFinite);
  const pick = (f) => ps.map(f).filter(v => v != null && Number.isFinite(v));
  const winds = pick(p => mph(p.windSpeed)), pops = pick(p => p.probabilityOfPrecipitation?.value), hum = pick(p => p.relativeHumidity?.value);
  const worst = [...ps].sort((a, b) => (b.probabilityOfPrecipitation?.value || 0) - (a.probabilityOfPrecipitation?.value || 0))[0];
  return {
    tempF: temps.length ? Math.round(temps.reduce((a, b) => a + b, 0) / temps.length) : null, lowF: temps.length ? Math.min(...temps) : null, highF: temps.length ? Math.max(...temps) : null,
    windMph: winds.length ? Math.max(...winds) : null, windDir: first.windDirection || null, pop: pops.length ? Math.max(...pops) : null,
    humidity: hum.length ? Math.round(hum.reduce((a, b) => a + b, 0) / hum.length) : null,
    forecast: (pops.length && Math.max(...pops) >= 30 ? worst : first).shortForecast || "", hours: ps.length, start: first.startTime,
  };
}
// raw grid data -> the game's hours: gusts, rain and snow amounts, feels-like
export function gridFor(j, [t0, t1]) {
  const P = j?.properties;
  if (!P) return null;
  const over = (key, how) => {
    const vals = [];
    for (const v of P[key]?.values || []) {
      const [a, b] = interval(v.validTime);
      if (b <= t0 || a >= t1 || v.value == null) continue;
      // amounts spread over an interval count for the share of it inside the game
      vals.push(how === "sum" ? v.value * Math.max(0, Math.min(b, t1) - Math.max(a, t0)) / (b - a) : v.value);
    }
    if (!vals.length) return null;
    return how === "sum" ? vals.reduce((x, y) => x + y, 0) : how === "max" ? Math.max(...vals) : how === "min" ? Math.min(...vals) : vals.reduce((x, y) => x + y, 0) / vals.length;
  };
  const unit = key => String(P[key]?.uom || "");
  const gust = over("windGust", "max"), qpf = over("quantitativePrecipitation", "sum"), snow = over("snowfallAmount", "sum"), feel = over("apparentTemperature", "min"), sky = over("skyCover", "avg");
  return {
    gustMph: gust == null ? null : /km_h/.test(unit("windGust")) ? kmhToMph(gust) : Math.round(gust),
    rainIn: qpf == null ? null : Math.round((/mm/.test(unit("quantitativePrecipitation")) ? qpf / 25.4 : qpf) * 100) / 100,
    snowIn: snow == null ? null : Math.round((/mm/.test(unit("snowfallAmount")) ? snow / 25.4 : snow) * 10) / 10,
    feelsF: feel == null ? null : /degC/.test(unit("apparentTemperature")) ? F(feel) : Math.round(feel),
    sky: sky == null ? null : Math.round(sky),
  };
}
// active alerts that matter outdoors
export function alertsFor(j) {
  return (j?.features || []).map(f => f.properties).filter(p => p?.event && p.status !== "Test").map(p => ({ event: p.event, severity: p.severity || "", ends: p.ends || p.expires || null, headline: p.headline || "" }))
    .filter((a, i, all) => all.findIndex(b => b.event === a.event) === i);
}
// latest station observation (a game under way)
export function obsOf(j) {
  const p = j?.properties;
  if (!p) return null;
  const v = x => x?.value ?? null;
  return { at: p.timestamp, tempF: F(v(p.temperature)), windMph: kmhToMph(v(p.windSpeed)), gustMph: kmhToMph(v(p.windGust)), text: p.textDescription || "", humidity: v(p.relativeHumidity) != null ? Math.round(v(p.relativeHumidity)) : null };
}

// everything -> what the engine reads ({ dome, tempF, windMph, precip }) plus the detail shown on the page
export function gameWeather({ hourly, grid, alerts, obs, live }) {
  if (!hourly && !(live && obs)) return null;
  const h = hourly || {}, g = grid || {}, now = live && obs && obs.tempF != null;
  const tempF = now ? obs.tempF : h.tempF, wind = now && obs.windMph != null ? Math.max(obs.windMph, h.windMph || 0) : h.windMph;
  const gust = Math.max(g.gustMph || 0, now ? obs.gustMph || 0 : 0) || null, text = (now ? obs.text : "") || h.forecast || "";
  const pop = h.pop ?? null, wet = /rain|shower|storm|drizzle/i.test(text), snowy = /snow|sleet|flurr|wintry|ice/i.test(text);
  // the engine's precipitation words: likely rain or snow during the game; "heavy" for a soaking (a quarter inch or more)
  let precip = "none";
  if ((snowy && (pop ?? 0) >= 40) || (g.snowIn || 0) >= 0.5) precip = (g.snowIn || 0) >= 2 || /heavy snow/i.test(text) ? "heavy snow" : "snow";
  else if ((wet && (pop ?? 0) >= 40) || (g.rainIn || 0) >= 0.1) precip = (g.rainIn || 0) >= 0.25 || /heavy rain/i.test(text) ? "heavy rain" : "rain";
  const bits = [tempF != null ? `${tempF}°F` : null, g.feelsF != null && tempF != null && Math.abs(g.feelsF - tempF) >= 5 ? `feels ${g.feelsF}°F` : null,
    wind != null ? `wind ${wind} mph${h.windDir ? ` ${h.windDir}` : ""}${gust && gust > (wind || 0) + 4 ? ` (gusts ${gust})` : ""}` : null,
    pop != null && pop >= 20 ? `${pop}% chance of ${snowy ? "snow" : "rain"}` : null, (g.rainIn || 0) >= 0.05 ? `${g.rainIn}" of rain` : null, (g.snowIn || 0) >= 0.1 ? `${g.snowIn}" of snow` : null, text || null];
  return {
    dome: false, tempF: tempF ?? null, windMph: wind ?? null, gustMph: gust, windDir: h.windDir || null, precip, pop, rainIn: g.rainIn ?? null, snowIn: g.snowIn ?? null,
    feelsF: g.feelsF ?? null, humidity: (now ? obs.humidity : null) ?? h.humidity ?? null, sky: g.sky ?? null, forecast: text,
    alerts: (alerts || []).map(a => a.event), now: !!now, src: now ? "NWS observation" : "NWS forecast",
    summary: bits.filter(Boolean).join(" · "),
  };
}
