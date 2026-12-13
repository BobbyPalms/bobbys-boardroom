// BeSoccer (besoccer.com, public pages): soccer's other leagues. Action Network's free feed covers six soccer leagues;
// BeSoccer's match pages carry the 1X2 (home / draw / away) prices of up to five US books (bet365, BetMGM, FanDuel,
// Fanatics, DraftKings) for many more (Portugal, the Netherlands, Mexico, Spain's second tier, Central America...).
// Moneylines only: no spreads or totals. Read politely: the day's match list, then only games starting within a few
// hours, each at most every 30 minutes. If the site answers with a bot check instead of the page, the job stops and
// waits; it never tries to get around it.
export const BS_BASE = "https://www.besoccer.com";
export const bsDayUrl = ymdDash => `${BS_BASE}/livescore/${ymdDash}`;
export const bsMatchUrl = path => `${BS_BASE}/match/${path}`;
export const BS_BOOKS = { "bet365.us": ["bet365", "bet365"], "betmgm.us": ["betmgm", "BetMGM"], fanduel: ["fanduel", "FanDuel"], fanatics: ["fanatics", "Fanatics"], draftkings: ["draftkings", "DraftKings"] };
export const BS_KEYS = new Set(Object.values(BS_BOOKS).map(([k]) => k));
// a bot check (or any page that isn't a match page) instead of the real thing
export const bsBlocked = (status, html) => status !== 200 || !html || /<title>\s*Client Challenge/i.test(html) || (!/SportsEvent/.test(html) && !/\/match\//.test(html));
// the day's match list -> match paths ("home-slug/away-slug/id")
export const bsMatchPaths = html => [...new Set([...String(html || "").matchAll(/\/match\/([a-z0-9-]+\/[a-z0-9-]+\/\d+)/g)].map(m => m[1]))];
const decToAm = d => { const x = Number(d); if (!(x > 1.0001)) return null; return x >= 2 ? Math.round((x - 1) * 100) : Math.round(-100 / (x - 1)); };
const unesc = s => String(s).replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, "&");
// one match page -> { oid, t, home, away, books, status } (books keyed like the other feeds, stamped `at`), or null
export function parseBsMatch(html, path, at = new Date().toISOString()) {
  const h = String(html || "");
  const ldm = h.match(/<script[^>]*application\/ld\+json[^>]*>\s*(\{[\s\S]*?"@type"\s*:\s*"SportsEvent"[\s\S]*?\})\s*<\/script>/);
  if (!ldm) return null;
  let ld; try { ld = JSON.parse(ldm[1]); } catch (_) { return null; }
  const home = ld.homeTeam?.name, away = ld.awayTeam?.name, t = ld.startDate ? new Date(ld.startDate).toISOString() : null;
  if (!home || !away || !t) return null;
  const status = /EventScheduled/.test(ld.eventStatus || "") ? "scheduled" : "other";
  const books = {};
  const bm = h.match(/id="data-bet-banners-pre"[^>]*data_banners='([^']*)'/) || h.match(/id="data-bet-banners-pre"[^>]*data_banners="([^"]*)"/);
  if (bm) {
    let d = null; try { d = JSON.parse(unesc(bm[1])); } catch (_) { d = null; }
    for (const list of Object.values(d || {})) for (const b of list || []) {
      const map = BS_BOOKS[String(b.name || "").toLowerCase()]; if (!map || books[map[0]]) continue;
      const row = (b.rows || [])[0], bets = row?.bets || [], val = c => bets.find(x => String(x.column).toLowerCase() === c && x.active !== false && !x.strikethrough)?.value;
      const H = decToAm(val("1")), X = decToAm(val("x")), A = decToAm(val("2"));
      if (H == null || X == null || A == null) continue;
      books[map[0]] = { title: map[1], ml: { home: H, away: A, draw: X }, u: at, at, src: "bs" };
    }
  }
  const id = (path.match(/(\d+)$/) || [])[1] || path;
  return { oid: `bs${id}`, path, t, home, away, status, books, league: ld.description || "" };
}
