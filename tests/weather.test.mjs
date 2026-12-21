// Game-time weather from the National Weather Service (src/weather.js). Fixtures are real api.weather.gov and ESPN
// answers (tests/fixtures/nws_samples.json: Arrowhead Stadium's grid, Nov 30).
import { readFileSync } from "fs";
import { outdoorGames, geoQueries, nominatimUrl, parsePoint, hourlyFor, gridFor, alertsFor, obsOf, gameWeather, interval, gameWindow } from "../src/weather.js";
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) pass++; else { fail++; console.log("  FAIL:", n, d === undefined ? "" : JSON.stringify(d).slice(0, 400)); } };
const fx = JSON.parse(readFileSync(new URL("./fixtures/nws_samples.json", import.meta.url)));

const og = outdoorGames(fx.board);
check("board: only outdoor US venues (domes left out)", og.length > 0 && !og.some(g => /Ford Field|AT&T Stadium/.test(g.venue.name)) && og.some(g => g.venue.name === "Raymond James Stadium"), og.map(g => g.venue.name));
check("board: venue city, state and id kept", og.every(g => g.venue.id && g.venue.city && g.venue.state));
check("board: a venue abroad is left out", outdoorGames({ events: [{ id: "1", date: "2026-12-01T00:00Z", competitions: [{ venue: { id: "9", fullName: "Wembley", indoor: false, address: { city: "London", country: "England" } } }] }] }).length === 0);
check("geocoder queries: venue first, then zip, then city", JSON.stringify(geoQueries({ name: "Arrowhead Stadium", city: "Kansas City", state: "MO", zip: "64129" })) === JSON.stringify(["Arrowhead Stadium, Kansas City, MO", "zip:64129", "Kansas City, MO, USA"]));
check("geocoder url", /nominatim\.openstreetmap\.org\/search\?q=Arrowhead/.test(nominatimUrl("Arrowhead Stadium, Kansas City, MO")) && /postalcode=64129/.test(nominatimUrl("zip:64129")));

const pt = parsePoint(fx.points);
check("points: the venue's forecast grid", pt.office === "EAX" && pt.x === 47 && /forecast\/hourly$/.test(pt.hourly) && /stations$/.test(pt.stations), pt);
check("interval parsing (ISO 8601 durations)", (() => { const [a, b] = interval("2026-11-30T16:00:00+00:00/PT6H"); return b - a === 6 * 3600e3 && a === Date.parse("2026-11-30T16:00:00Z"); })() && (() => { const [a, b] = interval("2026-11-30T16:00:00+00:00/P1DT2H"); return b - a === 26 * 3600e3; })());

const t0 = fx.hourly.properties.periods[2].startTime, win = gameWindow(t0, 3);
const h = hourlyFor(fx.hourly, win);
check("hourly: the game's three hours", h.hours === 3 && Number.isFinite(h.tempF) && h.windMph != null && h.forecast, h);
check("hourly: wind is the top of a range ('5 to 10 mph' -> 10)", hourlyFor({ properties: { periods: [{ startTime: "2026-12-01T18:00:00Z", endTime: "2026-12-01T19:00:00Z", temperature: 40, temperatureUnit: "F", windSpeed: "5 to 10 mph", windDirection: "N", shortForecast: "Sunny", probabilityOfPrecipitation: { value: 0 } }] } }, gameWindow("2026-12-01T18:00:00Z", 1)).windMph === 10);
check("hourly: nothing in the window -> null", hourlyFor(fx.hourly, gameWindow("2030-01-01T00:00:00Z", 3)) === null);
const g = gridFor(fx.grid, win);
check("grid: gusts in mph, feels-like in °F, rain and snow in inches", g && (g.gustMph == null || g.gustMph < 80) && (g.feelsF == null || (g.feelsF > -40 && g.feelsF < 120)) && g.rainIn != null && g.snowIn != null, g);
const G = { properties: { quantitativePrecipitation: { uom: "wmoUnit:mm", values: [{ validTime: "2026-12-01T18:00:00+00:00/PT6H", value: 12.7 }] }, windGust: { uom: "wmoUnit:km_h-1", values: [{ validTime: "2026-12-01T18:00:00+00:00/PT1H", value: 48.3 }] } } };
check("grid: a 6-hour amount counts for the share inside the game (half an inch over 6 h -> 0.25\" in 3 h)", gridFor(G, gameWindow("2026-12-01T18:00:00Z", 3)).rainIn === 0.25 && gridFor(G, gameWindow("2026-12-01T18:00:00Z", 3)).gustMph === 30);
check("alerts: event names, no duplicates or tests", JSON.stringify(alertsFor({ features: [{ properties: { event: "Wind Advisory", status: "Actual" } }, { properties: { event: "Wind Advisory", status: "Actual" } }, { properties: { event: "Test Message", status: "Test" } }] }).map(a => a.event)) === '["Wind Advisory"]');
const ob = obsOf(fx.obs);
check("observation: °C -> °F, km/h -> mph", ob.tempF === 46 && ob.windMph === 5 && ob.text === "Clear", ob);

const w = gameWeather({ hourly: h, grid: g, alerts: [], obs: null, live: false });
check("game weather: what the engine reads", w.dome === false && Number.isFinite(w.tempF) && w.windMph != null && ["none", "rain", "heavy rain", "snow", "heavy snow"].includes(w.precip) && w.src === "NWS forecast", w);
check("game weather: summary names temperature and wind", /°F/.test(w.summary) && /wind \d+ mph/.test(w.summary), w.summary);
const wet = gameWeather({ hourly: { tempF: 48, windMph: 18, windDir: "NW", pop: 80, forecast: "Rain Showers Likely", humidity: 90 }, grid: { gustMph: 34, rainIn: 0.3, snowIn: 0, feelsF: 40 } });
check("rain likely and a soaking -> 'heavy rain'; gusts and feels-like shown", wet.precip === "heavy rain" && /gusts 34/.test(wet.summary) && /feels 40°F/.test(wet.summary) && /80% chance of rain/.test(wet.summary), wet);
check("a slight chance of showers stays dry", gameWeather({ hourly: { tempF: 60, windMph: 5, pop: 20, forecast: "Slight Chance Rain Showers" }, grid: { rainIn: 0.01 } }).precip === "none");
check("snow likely -> snow; a big snowfall -> heavy snow", gameWeather({ hourly: { tempF: 28, windMph: 10, pop: 70, forecast: "Snow Likely" }, grid: { snowIn: 0.8 } }).precip === "snow" && gameWeather({ hourly: { tempF: 25, windMph: 10, pop: 90, forecast: "Snow" }, grid: { snowIn: 3 } }).precip === "heavy snow");
const lv = gameWeather({ hourly: { tempF: 50, windMph: 8, pop: 0, forecast: "Sunny" }, obs: { tempF: 46, windMph: 15, gustMph: 25, text: "Windy" }, live: true });
check("a game under way: the station's observation leads (stronger wind kept)", lv.tempF === 46 && lv.windMph === 15 && lv.src === "NWS observation" && lv.now, lv);
check("nothing to go on -> null", gameWeather({}) === null);

const app = readFileSync(new URL("../src/boardroom.jsx", import.meta.url), "utf8") + readFileSync(new URL("../src/tracker.js", import.meta.url), "utf8").replace(/^export /gm, "");   // the engine moved to src/tracker.js
check("the page uses the NWS reading in place of ESPN's (domes stay domes)", /NWS_WX\[sport\]\?\.\[String\(g\.id\)\]/.test(app) && /!g\.wx\?\.dome/.test(app));
console.log(`weather: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
