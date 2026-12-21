// One line-icon set for the whole UI: 24-unit drawings shown at 16 px, 1.5 stroke, currentColor.
const D = {
  ticket: "M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2z M13 5v2 M13 11v2 M13 17v2",
  tools: "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z",
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75",
  flame: "M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z",
  target: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12z M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  trend: "M22 7l-8.5 8.5-5-5L2 17 M16 7h6v6",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 6v6l4 2",
  versus: "M8 3L4 7l4 4 M4 7h16 M16 21l4-4-4-4 M20 17H4",
  alert: "M21.73 18l-8-14a2 2 0 0 0-3.46 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3z M12 9v4 M12 17h.01",
  crown: "M2 4l3 12h14l3-12-6 7-4-7-4 7-6-7z M5 20h14",
  waves: "M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1 M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1 M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1",
  zap: "M13 2L3 14h9l-1 8 10-12h-9l1-8z",
  rise: "M7 17L17 7 M7 7h10v10",
  layers: "M12 2l10 5-10 5L2 7z M2 12l10 5 10-5 M2 17l10 5 10-5",
  magnet: "M6 15l-4-4 6.75-6.77a7.79 7.79 0 0 1 11 11L13 22l-4-4 6.39-6.36a2.14 2.14 0 0 0-3-3L6 15 M5 8l4 4 M12 15l4 4",
  gem: "M6 3h12l4 6-10 13L2 9z M11 3L8 9l4 13 4-13-3-6 M2 9h20",
  sliders: "M4 21v-7 M4 10V3 M12 21v-9 M12 8V3 M20 21v-5 M20 12V3 M1 14h6 M9 8h6 M17 16h6",
  snow: "M2 12h20 M12 2v20 M20 16l-4-4 4-4 M4 8l4 4-4 4 M16 4l-4 4-4-4 M8 20l4-4 4 4",
  card: "M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z",
  star: "M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z",
  list: "M8 6h13 M8 12h13 M8 18h13 M3 6h.01 M3 12h.01 M3 18h.01",
  refresh: "M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8 M21 3v5h-5 M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16 M8 16H3v5",
  play: "M7 4l13 8-13 8z",
  dot: "M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z",
  plane: "M17.8 19.2L16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z",
  wind: "M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2 M9.6 4.6A2 2 0 1 1 11 8H2 M12.6 19.4A2 2 0 1 0 14 16H2",
  bars: "M3 3v18h18 M8 17V9 M13 17V5 M18 17v-6",
  pin: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z M12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
  volleyball: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 2c0 6 4 10 10 10 M12 12C8 8 4 7 3 7 M12 12c-2 4-2 7-1 10",
  // sports
  football: "M3 21C3 11 11 3 21 3c0 10-8 18-18 18z M9 15l6-6 M10.5 10.5l3 3 M8.5 12.5l3 3",
  basketball: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 2v20 M2 12h20 M5 5c3 3 3 11 0 14 M19 5c-3 3-3 11 0 14",
  baseball: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M6 4c3 3 3 13 0 16 M18 4c-3 3-3 13 0 16",
  hockey: "M5 3l8 15h7 M15 21.5h6",
  soccer: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 8l3.5 2.5-1.3 4H9.8l-1.3-4z M12 8V2 M15.5 10.5l5.5-1.8 M14.2 14.5l3.3 4.5 M9.8 14.5l-3.3 4.5 M8.5 10.5L3 8.7",
  tennis: "M10 15a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z M14.5 13.5L21 20 M10 2v13 M3.5 8.5h13",
  mma: "M7 4h9a3 3 0 0 1 3 3v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V6a2 2 0 0 1 2-2z M8 16v4h8v-4 M5 9h4",
  golf: "M12 3v16 M12 3l7 3-7 3 M7 21h10",
  racing: "M5 21V4 M5 4h14v9H5 M10 4v9 M15 4v9 M5 8.5h14",
  rugby: "M3 21C3 11 11 3 21 3c0 10-8 18-18 18z",
  lacrosse: "M4 21l8-11 M12 10c-2.5-4 1-8 5-7 3 3 2 7-2 8-1.2.2-2.2-.3-3-1z",
  fieldhockey: "M6 3l5 15c.8 2.4 4 2.4 5 0",
};
const OF = { "⚾": "baseball", "🏈": "football", "🏀": "basketball", "🏒": "hockey", "⚽": "soccer", "🎾": "tennis", "🥊": "mma", "⛳": "golf", "🏁": "racing", "🏉": "rugby", "🥍": "lacrosse", "🏑": "fieldhockey", "🏐": "volleyball", "🤽": "waves", "🌬": "wind", "😴": "clock", "✈": "plane", "🔥": "flame", "📍": "pin", "🦺": "shield", "📊": "bars", "🎯": "target", "📈": "trend", "⚔": "versus", "🤝": "versus", "⚠": "alert" };

export function Icon({ name, size = 16, style }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, verticalAlign: "-3px", ...style }}>
    {(D[name] || D.dot).split(" M").map((d, i) => <path key={i} d={(i ? "M" : "") + d}/>)}
  </svg>;
}
// a sport's emoji (SPORT_CFG / the sport menu keep them as data) drawn as its line icon
export const SportIcon = ({ children }) => <Icon name={OF[String(children).replace(/\ufe0f/g, "").trim()] || "dot"}/>;
