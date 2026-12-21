import { useState, useEffect, useRef, useMemo, Fragment } from "react";
import { liveFeed, liveExtras } from "./livetrack.js";
import { parseFinal, finalRundown, algoReview, teamStatRows, colOrder, groupTitle } from "./postgame.js";
import { UP, HARD, SOFT, PAIRS, SURRENDER, KEY, bookCall } from "./book.js";
import { propOf, gameFor, legProgress, kalshiGameLeg } from "./legtrack.js";
import { parseTicket, OUT_BOOKS, statsFor, STAT_NAME, PROP_STATS } from "./ticket.js";
import { eloP, readSets, tourOf, h2hShard, parseSetScores, fitServe, tennisSim, overProb, coverProb, TOUR_GAMES } from "./ratings.js";
import { liveBoard, parseLineups } from "./routes.js";
import { parsePick, resolvePick, slipPrice, readOdds, fmtAm, legLabel, amToDec, money as cash, USERNAME_RE, amToPct, readOddsAs, fmtOdds as oddsAs, legFromRow } from "./bets.js";
import { seriesFor, mapLeg, sizeOrder, priceToAm, cents, comboCollection, bestComboQuote, quotesPath, positionOf, sellValue, sellOrder, bestSellQuote, feeEstimate, comboEstimate, syncPayload, comboCost, fillTotals, buyYesContracts, sellYesContracts, kalshiGameCode, gameEvents, sidePrices, importKey, signHeaders, savedKey, saveKey, forgetKey, API_ROOT, indexMarkets, kalshiSearch, kalshiLeg, quoteMarket, planFunding, transferBody } from "./kalshi.js";
import { MENU, menuFor, placeOf, itemLabel } from "./sportmenu.js";
import { TECHS } from "./blender.js";
import { snapGame } from "./kalshilog.js";
import { practiceRow, practiceNow } from "./practice.js";
import { V7, gapOf, provenOf } from "./v7.js";
import { ROSTER_FAM } from "./roster.js";
import { ROUTES, summaryUrl, ymd, etDayLabel, pool, sportsDay, sportsDayISO, fieldBoard, leagueName } from "./routes.js";
import { SPORT_CFG, SPORT_KEYS, isIndiv, isField, board, leaguesOn, manyLeagues, LEAGUE, sleep, num, DATA_BASE, getJSON, dataFile, liveState, fetchMatchup, POWER, POWER_DEF, RESULTS, powerLeague, skaterStrength, poolSide, buildPlan, runSimulations, computeSignals, algoCallV7, gapWords, callLines, driverLine, miniRundown, MU_FILES, loadMatchups, muReport, muEdgeTeam, muTagTxt, muSideWords, muN, loadRoster, fetchRundown, SPREAD_SD, tennisV7, fetchIndiv, SLAM, tennisLiveFrom, indivMatchup, SLATE_TTL_MS, etDay, peekSlate, slateIdOf, getSlate, priceGame, fmtOdds, fmtLine, pair, V4_KEEP, V5, fairPrices, CLV_MIN, pickBar, v7Suspect, twoWayBar, v7Dups, calP, fitPlatt, v7Fair, v7Gap, pickBarV7, setKalshiBook, loadLiveOdds, liveBooksFor, loadOdds, loadKalshiNow, eloFor, blendPrior, blendWeights, techAnswers, kalshiAsk, kalshiOdds, noteKalshi, voteBet, startBlend, blendW, makeBet, candidates, pc, gradeV7, rankSlate, liveBase, livePrice, TRACK_LS, etISO, reconstructCall, gradePlay, learnFrom, reportCard, LEARNED, loadLearned, indivFinal, splitNote, _powerFits, tracker } from "./tracker.js";
export { tracker };   // the tests read it here; scripts/track.mjs imports src/tracker.js

export const engine = { twoWayBar, v7Dups, tennisV7, v7Suspect, noteKalshi, kalshiCall, matchOutsideLeg, algoCallV7, callLines, V7, pickBarV7, v7Gap, v7Fair, calP, fitPlatt, gradeV7, runSimulations, priceGame, liveState, LEAGUE, learnFrom, buildPlan, fetchMatchup, driverLine, poolSide, powerLeague, RESULTS, _powerFits, startBlend, makeBet, reportCard, candidates, pickBar, fairPrices, V5, V4_KEEP, techAnswers, voteBet, kalshiAsk, kalshiOdds, blendPrior, blendWeights, setKalshiBook, eloFor, RESULTS_: () => RESULTS, livePrice, liveBase, get LIVE_EDGE() { return V7.liveEdge; }, kalshi401 };   // for the tests

// ─── JARVIS / MATRIX THEME ───────────────────────────────────────────────────
// BOBBY'S BOARDROOM palette. brand is the exact #8F00FF; it is dark for small text on a dark page, so text, borders
// and highlights use the lighter tints below (all >= 5:1 against the page background).
const T = { ink:"#F1E6FF", dim:"#B9A2D6", faint:"#8E75AE", line:"rgba(167,80,255,.30)", chrome:"#C27BFF", brand:"#8F00FF", panel:"rgba(14,4,26,.78)" };
const F = { d:"'Orbitron','Rajdhani',ui-sans-serif,sans-serif", m:"'Share Tech Mono','JetBrains Mono',ui-monospace,monospace" };
const SEG = "repeating-linear-gradient(90deg,#000 0 7px,transparent 7px 9px)";
const CSS = `@import url('https://fonts.googleapis.com/css2?family=Orbitron:wght@500;700;900&family=Share+Tech+Mono&display=swap');
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes scan{from{transform:translateY(-140px)}to{transform:translateY(100vh)}}
@keyframes blink{50%{opacity:.2}}
@keyframes boot{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
button{font-family:inherit}button:focus-visible,input:focus-visible{outline:2px solid #C27BFF;outline-offset:2px}
::-webkit-scrollbar{display:none}
.bb-top{grid-template-columns:auto minmax(0,1fr) auto;grid-template-areas:"brand status clock"}
.bb-top>span:nth-child(2){text-align:center}
@media (max-width:520px){.bb-top{grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"brand clock" "status status"}.bb-top>span:nth-child(2){text-align:left}}
.bb-sports{grid-template-columns:repeat(12,minmax(0,1fr))}
.bb-cats{grid-template-columns:repeat(11,minmax(0,1fr))}
.bb-split{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:16px;align-items:start;margin-top:14px}
.bb-split-side{position:sticky;top:10px}
.bb-split-side>section:first-of-type{margin-top:14px}
@media (max-width:860px){.bb-split{grid-template-columns:minmax(0,1fr)}.bb-split-side{position:static}}
.bb-tiles4{grid-template-columns:repeat(4,minmax(0,1fr))}
.bb-tiles2{grid-template-columns:repeat(2,minmax(0,1fr))}
@media (max-width:520px){.bb-tiles4{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:420px){.bb-hide-narrow{display:none}}
.bb-book{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start;margin-top:4px}
.bb-book-rail{flex:0 1 220px;min-width:200px}
.bb-book-main{flex:999 1 560px;min-width:0}
.bb-book-slip{flex:1 1 300px;min-width:min(280px,100%)}
.bb-book-slip>section:first-child,.bb-pageslip>section:first-child{margin-top:14px}
@media (min-width:1000px){.bb-book-slip{position:sticky;top:10px;max-height:calc(100vh - 20px);overflow-y:auto}}
@media (max-width:860px){.bb-book-rail{flex-basis:100%}}
@media (max-width:720px){.bb-cats{grid-template-columns:repeat(6,minmax(0,1fr))}}
@media (max-width:440px){.bb-cats{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media (max-width:720px){.bb-sports{grid-template-columns:repeat(6,minmax(0,1fr))}}
@media (max-width:440px){.bb-sports{grid-template-columns:repeat(4,minmax(0,1fr))}}
.bb-tabs{grid-template-columns:repeat(6,minmax(0,1fr))}
@media (max-width:640px){.bb-tabs{grid-template-columns:repeat(3,minmax(0,1fr))}}
.bb-subtabs{grid-template-columns:repeat(5,minmax(0,1fr))}
@media (max-width:760px){.bb-subtabs{grid-template-columns:repeat(6,minmax(0,1fr))}.bb-subtabs>button{grid-column:span 2}.bb-subtabs>button:nth-child(n+4){grid-column:span 3;border-top:1px solid rgba(143,0,255,.25)!important}}
.bb-subtabs6{grid-template-columns:repeat(6,minmax(0,1fr))}
@media (max-width:760px){.bb-subtabs6>button:nth-child(n+4){grid-column:span 2}}
.bb-stats{grid-template-columns:repeat(5,minmax(0,1fr))}
@media (max-width:560px){.bb-stats{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}`;

// ─── TEAM COLORS: always distinct, one color per team everywhere ─────────────
const NEON = { red:"#FF3355", blue:"#2F9BFF", gold:"#FFC226", green:"#2BFF88", orange:"#FF7A1A", purple:"#B65CFF", teal:"#17F2D0", silver:"#C3CEDD", maroon:"#FF5C7C", navy:"#5B7CFF", white:"#F1F6FF", black:"#8A94A8" };
const POOL = ["#FF3355","#2F9BFF","#FFC226","#2BFF88","#FF7A1A","#B65CFF","#17F2D0","#FF4FD8"];
const AWAY_DEF = POOL[0], HOME_DEF = POOL[1];
function hsl(hex){const n=parseInt(hex.slice(1),16),r=(n>>16&255)/255,g=(n>>8&255)/255,b=(n&255)/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;let h=0;if(d){h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;h*=60;if(h<0)h+=360;}return{h,s:mx?d/mx:0,l:(mx+mn)/2};}
const hueGap=(a,b)=>{const d=Math.abs(a-b)%360;return d>180?360-d:d;};
function clash(a,b){const A=hsl(a),B=hsl(b),ga=A.s<.25,gb=B.s<.25;if(ga&&gb)return Math.abs(A.l-B.l)<.25;if(ga!==gb)return false;return hueGap(A.h,B.h)<50;}
function teamColors(away,home){const A=NEON[away.color]||AWAY_DEF;let H=NEON[home.color]||HOME_DEF;if(clash(A,H))H=POOL.find(c=>!clash(A,c))||HOME_DEF;return{A,H};}

// ─── HUD PRIMITIVES ──────────────────────────────────────────────────────────
function Rain(){
  const ref=useRef(null);
  useEffect(()=>{
    if(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const c=ref.current,x=c.getContext("2d"),ch="アイウエオカキクケコサシスセソタチツテト0123456789ABCDEF";
    let w,h,cols,drops,id,last=0;
    const fit=()=>{w=c.width=innerWidth;h=c.height=innerHeight;cols=Math.ceil(w/16);drops=Array.from({length:cols},()=>Math.random()*h/16);};
    fit();addEventListener("resize",fit);
    const tick=t=>{id=requestAnimationFrame(tick);if(t-last<65)return;last=t;
      x.fillStyle="rgba(7,1,13,.13)";x.fillRect(0,0,w,h);x.font="14px monospace";
      for(let i=0;i<cols;i++){const y=drops[i]*16;x.fillStyle=Math.random()>.97?"#EBD6FF":"#8F00FF";x.fillText(ch[Math.random()*ch.length|0],i*16,y);if(y>h&&Math.random()>.975)drops[i]=0;drops[i]++;}};
    id=requestAnimationFrame(tick);
    return()=>{cancelAnimationFrame(id);removeEventListener("resize",fit);};
  },[]);
  return <canvas ref={ref} style={{position:"fixed",inset:0,zIndex:0,opacity:.2,pointerEvents:"none"}}/>;
}
function Clock(){const [t,setT]=useState(new Date());useEffect(()=>{const i=setInterval(()=>setT(new Date()),1000);return()=>clearInterval(i);},[]);return <span>{t.toLocaleTimeString([], {hour12:false})}</span>;}
function Shell({children,status="online",wide=false}){
  const fx={position:"fixed",left:0,right:0,zIndex:1,pointerEvents:"none"};
  return <div style={{minHeight:"100vh",background:"radial-gradient(ellipse at 50% -10%,#2b0a52 0%,#12031f 45%,#07010d 100%)",color:T.ink,fontFamily:F.m,position:"relative",overflow:"hidden"}}>
    <style>{CSS}</style><Rain/>
    <div style={{...fx,top:0,bottom:0,background:"repeating-linear-gradient(0deg,rgba(0,0,0,.26) 0 1px,transparent 1px 3px)"}}/>
    <div style={{...fx,top:0,height:140,background:"linear-gradient(180deg,transparent,rgba(143,0,255,0.13),transparent)",animation:"scan 8s linear infinite"}}/>
    <div style={{position:"relative",zIndex:2,maxWidth:wide?1180:940,margin:"0 auto",padding:"0 14px 56px",animation:"boot .7s ease-out"}}>
      <div className="bb-top" style={{display:"grid",columnGap:12,rowGap:6,alignItems:"center",padding:"12px 2px",borderBottom:`1px solid ${T.line}`,fontSize:11,color:T.dim}}>
        <span style={{gridArea:"brand",fontFamily:F.d,letterSpacing:3,color:T.chrome,fontSize:11,whiteSpace:"nowrap"}}>BOBBY'S BOARDROOM</span>
        <span style={{gridArea:"status",minWidth:0,lineHeight:1.4}}><span style={{color:T.chrome,animation:"blink 1.6s infinite"}}>●</span> {status}</span>
        <span style={{gridArea:"clock",whiteSpace:"nowrap",textAlign:"right"}}><Clock/></span>
      </div>
      {children}
    </div>
  </div>;
}
function Panel({title,right,color=T.chrome,children,style}){
  const k=(v,h)=>({position:"absolute",width:10,height:10,[v]:-1,[h]:-1,[`border${v[0].toUpperCase()+v.slice(1)}`]:`2px solid ${color}`,[`border${h[0].toUpperCase()+h.slice(1)}`]:`2px solid ${color}`});
  return <section style={{position:"relative",background:T.panel,backdropFilter:"blur(6px)",border:`1px solid ${T.line}`,padding:"14px 14px 12px",marginTop:14,...style}}>
    <i style={k("top","left")}/><i style={k("top","right")}/><i style={k("bottom","left")}/><i style={k("bottom","right")}/>
    {title&&<div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:11,gap:8}}><span style={{fontFamily:F.d,fontSize:11,letterSpacing:2,color}}>{title}</span>{right&&<span style={{fontSize:11,color:T.dim}}>{right}</span>}</div>}
    {children}
  </section>;
}
const Ico=({children})=><span style={{filter:"grayscale(1) brightness(1.5)"}}>{children}</span>;
function Ring({pct,color,size=108,label}){
  const [on,setOn]=useState(false);useEffect(()=>{const t=setTimeout(()=>setOn(true),90);return()=>clearTimeout(t);},[]);
  const c=size/2,r=c-9,C=2*Math.PI*r;
  return <div style={{position:"relative",width:"100%",maxWidth:size,aspectRatio:"1 / 1",margin:"0 auto"}}>
    <svg width="100%" height="100%" viewBox={`0 0 ${size} ${size}`} style={{transform:"rotate(-90deg)"}}>
      <circle cx={c} cy={c} r={c-1.5} fill="none" stroke={color} strokeOpacity=".4" strokeDasharray="2 6" style={{transformOrigin:`${c}px ${c}px`,animation:"spin 28s linear infinite"}}/>
      <circle cx={c} cy={c} r={r} fill="none" stroke="rgba(143,0,255,0.22)" strokeWidth="7"/>
      <circle cx={c} cy={c} r={r} fill="none" stroke={color} strokeWidth="7" strokeDasharray={`${on?C*Math.min(pct,100)/100:0} ${C}`} style={{filter:`drop-shadow(0 0 6px ${color})`,transition:"stroke-dasharray 1.5s cubic-bezier(.2,.8,.2,1)"}}/>
    </svg>
    <div style={{position:"absolute",inset:0,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center"}}>
      <div style={{fontFamily:F.d,fontSize:`min(${size*.19}px, ${(size*.19/108*26).toFixed(2)}vw)`,fontWeight:700,color,textShadow:`0 0 10px ${color}88`,whiteSpace:"nowrap"}}>{pct.toFixed(1)}%</div>
      <div style={{fontSize:11,color:T.dim,marginTop:2,whiteSpace:"nowrap"}}>{label}</div>
    </div>
  </div>;
}
function StatBar({label,valA,valB,colorA,colorB,fmtA,fmtB,lowerIsBetter}){
  const g=v=>Math.max(v,0.01),eA=lowerIsBetter?1/g(valA):valA,eB=lowerIsBetter?1/g(valB):valB,tot=eA+eB||1;
  return <div style={{marginBottom:14}}>
    <div style={{display:"grid",gridTemplateColumns:"auto minmax(0,1fr) auto",gap:10,alignItems:"baseline",marginBottom:5}}>
      <b style={{color:colorA,fontFamily:F.d,fontSize:13,whiteSpace:"nowrap"}}>{fmtA??valA.toFixed(2)}</b>
      <span style={{color:T.dim,fontSize:11,textAlign:"center",lineHeight:1.35}}>{label}</span>
      <b style={{color:colorB,fontFamily:F.d,fontSize:13,whiteSpace:"nowrap",textAlign:"right"}}>{fmtB??valB.toFixed(2)}</b>
    </div>
    <div style={{display:"flex",height:7,gap:2,WebkitMaskImage:SEG,maskImage:SEG}}>
      <div style={{width:`${(eA/tot)*100}%`,background:colorA,boxShadow:`0 0 10px ${colorA}`,transition:"width 1.2s"}}/>
      <div style={{flex:1,background:colorB,boxShadow:`0 0 10px ${colorB}`}}/>
    </div>
  </div>;
}
function FactorRow({factor,awayColor,homeColor,awayAbbr,homeAbbr}){
  const col=factor.side==="home"?homeColor:factor.side==="away"?awayColor:T.faint;
  const side=factor.side==="home"?`→ ${homeAbbr}`:factor.side==="away"?`→ ${awayAbbr}`:"neutral";
  const hP=((factor.hm-1)*100).toFixed(1),aP=((factor.am-1)*100).toFixed(1),show=factor.hm!==1||factor.am!==1;
  return <div style={{marginBottom:8,padding:"9px 11px",background:"rgba(14,4,26,.6)",border:`1px solid ${T.line}`,borderLeft:`3px solid ${col}`}}>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8}}>
      <div style={{fontSize:13,color:T.ink}}><Ico>{factor.icon}</Ico> {factor.label}</div>
      <div style={{textAlign:"right"}}>
        <div style={{fontSize:12,color:col===T.faint?T.dim:col,fontFamily:F.d}}>{side}</div>
        {show&&<div style={{fontSize:10,marginTop:2}}><span style={{color:homeColor}}>{homeAbbr} {hP>0?"+":""}{hP}%</span><span style={{color:T.faint}}> · </span><span style={{color:awayColor}}>{awayAbbr} {aP>0?"+":""}{aP}%</span></div>}
      </div>
    </div>
    <div style={{fontSize:12,color:T.dim,marginTop:4}}>{factor.desc}</div>
    {factor.note&&<div style={{fontSize:11,color:T.faint,marginTop:2}}>{factor.note}</div>}
  </div>;
}
// The lineup's team rating, shown above the team's scoring numbers, with what it's worth in tonight's projection.
function TeamRating({ team, col }) {
  const li = team.lineupInfo;
  if (!(li?.teamRating > 0)) return null;
  const r = li.teamRating, top = li.players.map(p => p.rating).filter(x => x != null).sort((a, b) => b - a).slice(0, 3);
  const lit = Math.max(1, Math.min(10, Math.round((r - 60) / 3.7)));
  return <div style={{ marginTop: 12, padding: "10px 12px", border: `1px solid ${col}66`, background: `${col}14` }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
      <div><div style={{ fontSize: 10, color: T.dim, letterSpacing: 1.5 }}>TEAM RATING</div>
        <div style={{ fontSize: 10, color: T.faint, marginTop: 2 }}>{li.rated} rated player{li.rated === 1 ? "" : "s"}{top.length ? ` · top 3 avg ${(top.reduce((a, b) => a + b, 0) / top.length).toFixed(1)}` : ""}</div></div>
      <div style={{ textAlign: "right" }}>
        <div style={{ fontFamily: F.d, fontSize: 22, fontWeight: 700, color: col, textShadow: `0 0 10px ${col}88` }}>{r.toFixed(1)}</div>
        <div style={{ display: "flex", gap: 1, justifyContent: "flex-end", marginTop: 2 }}>{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ width: 5, height: 5, background: i < lit ? col : T.faint, opacity: i < lit ? 1 : .4 }} />)}</div>
      </div>
    </div>
    {li.edge != null && <div style={{ fontSize: 10, color: T.dim, marginTop: 6 }}>In the projection: {li.edge >= 1 ? "+" : ""}{((li.edge - 1) * 100).toFixed(1)}% to their scoring against tonight's opponent lineup.</div>}
  </div>;
}
function LineupBlock({ team, col, sport }) {
  const li = team.lineupInfo;
  if (!li) return null;
  const when = li.from?.date ? new Date(li.from.date).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }) : "";
  const head = li.status === "official" ? (li.live ? "LIVE · this game's lineup and stats" : "OFFICIAL LINEUP · posted") : `PROBABLE LINEUP · last game${when ? ` (${when}${li.from?.name ? `, ${li.from.name}` : ""})` : ""}${li.moves?.length ? ", adjusted for injuries" : ""}`;
  const stat = p => [p.min != null ? `${Math.round(p.min)} min` : "", p.pts != null ? `${p.pts} ${SPORT_CFG[sport].unit === "G" ? "pts" : SPORT_CFG[sport].unit}` : ""].filter(Boolean).join(" · ");
  return <div style={{ marginBottom: 10 }}>
    <div style={{ fontSize: 10, color: li.status === "official" ? NEON.green : T.chrome, letterSpacing: 1.5, marginBottom: 4 }}>{head}{li.formation ? ` · ${li.formation}` : ""}</div>
    {li.players.map((p, j) => <div key={p.id || j} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 2px", borderBottom: `1px solid ${T.line}` }}>
      <div style={{ width: 26, fontSize: 11, color: T.dim }}>{p.pos}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, color: p.note ? col : T.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.name}</div>
        {p.note && <div style={{ fontSize: 10, color: T.faint, marginTop: 1 }}>{p.note}</div>}
        {p.why && <div style={{ fontSize: 10, color: T.faint, marginTop: 1 }}>season: {p.why}</div>}
      </div>
      <div style={{ flexShrink: 0, maxWidth: "55%", textAlign: "right" }}>
        {(li.status === "official" ? p.line : stat(p)) && <div style={{ fontSize: 10, color: li.live ? NEON.green : T.dim }}>{li.live && !p.starter ? "SUB · " : ""}{li.status === "official" ? p.line : stat(p)}</div>}
        {p.rating != null && <><div style={{ fontFamily: F.d, fontSize: 14, fontWeight: 700, color: col, textShadow: `0 0 8px ${col}77` }}>{p.rating}</div>
          <div style={{ display: "flex", gap: 1, justifyContent: "flex-end", marginTop: 2 }}>{Array.from({ length: 10 }, (_, i) => { const lit = Math.max(1, Math.min(10, Math.round((p.rating - 60) / 3.7))); return <i key={i} style={{ width: 4, height: 4, background: i < lit ? col : T.faint, opacity: i < lit ? 1 : .4 }} />; })}</div></>}
      </div>
    </div>)}
    {li.out?.length > 0 && <div style={{ fontSize: 11, color: "#FF8095", marginTop: 6 }}>Out of last game's lineup: {li.out.map(o => `${o.name} (${o.status})`).join(", ")}{li.adj < 1 ? ` · about ${((1 - li.adj) * 100).toFixed(1)}% off their scoring` : ""}</div>}
    {li.status !== "official" && <div style={{ fontSize: 10, color: T.faint, marginTop: 4 }}>Switches to the posted lineup automatically when it's announced.</div>}
  </div>;
}
function SkaterRow({player,color,sport}){
  const cfg=SPORT_CFG[sport],lit=Math.max(1,Math.min(10,Math.round((player.rating-60)/3.7)));
  return <div style={{display:"flex",alignItems:"center",gap:8,padding:"7px 2px",borderBottom:`1px solid ${T.line}`}}>
    <div style={{width:26,fontSize:11,color:T.dim}}>{player.pos}</div>
    <div style={{flex:1,minWidth:0}}>
      <div style={{fontSize:13,color:T.ink,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{player.name}</div>
      {player.note&&<div style={{fontSize:10,color:T.faint,marginTop:1}}>{player.note}</div>}
    </div>
    <div style={{textAlign:"right",flexShrink:0}}>
      <div style={{fontSize:10,color:T.dim}}>{cfg.sk2} {player.pts}</div>
      <div style={{fontFamily:F.d,fontSize:14,fontWeight:700,color,textShadow:`0 0 8px ${color}77`}}>{player.rating}</div>
      <div style={{display:"flex",gap:1,justifyContent:"flex-end",marginTop:2}}>{Array.from({length:10},(_,i)=><i key={i} style={{width:4,height:4,background:i<lit?color:T.faint,opacity:i<lit?1:.4}}/>)}</div>
    </div>
  </div>;
}

// ─── SIGNALS + PUBLIC BETTING ────────────────────────────────────────────────
const TONE={sharp:"#FFFFFF",model:"#C27BFF",info:"#B7A6CC",neutral:"#9A86B8"};
function SplitBar({l,lc,rc}){
  const s=(w,bg,al)=>({width:`${w}%`,background:bg,display:"flex",alignItems:"center",justifyContent:al,padding:"0 10px",fontSize:12,fontFamily:F.d,fontWeight:700,color:"#fff",textShadow:"0 0 6px #000",boxSizing:"border-box",minWidth:0});
  return <div style={{display:"flex",height:24,border:`1px solid ${T.line}`,overflow:"hidden"}}><div style={s(l,lc,"flex-start")}>{l}%</div><div style={s(100-l,rc,"flex-end")}>{100-l}%</div></div>;
}
function MoveChart({series}){
  const ok=series.filter(s=>s.open!=null&&s.now!=null);
  if(!ok.length) return null;
  const vals=ok.flatMap(s=>[s.open,s.now]);let lo=Math.min(...vals),hi=Math.max(...vals);const pad=Math.max(1,(hi-lo)*0.5);lo-=pad;hi+=pad;
  const W=320,H=90,x0=12,x1=W-52,y=v=>H-8-((v-lo)/(hi-lo))*(H-16);
  return <svg viewBox={`0 0 ${W} ${H}`} style={{width:"100%",height:H}}>
    {[0.25,0.5,0.75].map(f=><line key={f} x1={0} x2={W-36} y1={H*f} y2={H*f} stroke="rgba(143,0,255,0.25)" strokeDasharray="2 4"/>)}
    {ok.map((s,i)=><g key={i}>
      <line x1={x0} y1={y(s.open)} x2={x1} y2={y(s.now)} stroke={s.color} strokeWidth="2" strokeDasharray={s.dash?"5 4":undefined} style={{filter:`drop-shadow(0 0 4px ${s.color})`}}/>
      <circle cx={x0} cy={y(s.open)} r="3" fill={s.color}/><circle cx={x1} cy={y(s.now)} r="3" fill={s.color}/>
      <text x={x1+8} y={y(s.now)+3} fontSize="10" fill={s.color} fontFamily="monospace">{s.fmt(s.now)}</text></g>)}
  </svg>;
}
function SignalList({list}){
  const sharp=list.some(s=>s.tone==="sharp");
  return <div>
    {list.map((s,i)=><div key={i} style={{marginBottom:6,padding:"8px 11px",background:"rgba(14,4,26,.6)",border:`1px solid ${T.line}`,borderLeft:`3px solid ${TONE[s.tone]}`,boxShadow:s.tone==="sharp"?"0 0 12px rgba(255,255,255,.12)":"none"}}>
      <div style={{fontSize:12,color:TONE[s.tone],fontFamily:F.d}}><Ico>{s.icon}</Ico> {s.label}</div>
      <div style={{fontSize:12,color:T.dim,marginTop:3,lineHeight:1.5}}>{s.text}</div></div>)}
    {!sharp&&<div style={{fontSize:12,color:T.dim,padding:"4px 2px"}}>No sharp signals firing{list.length?"":" (no sourced market data found)"}.</div>}
  </div>;
}
function PublicBetting({md,signals,AWAY_C,HOME_C}){
  const [mk,setMk]=useState("ats");
  const pb=md.publicBetting||{},A=md.away.abbr,H=md.home.abbr,d=pb[mk];
  const sg=v=>v==null?"—":(v>0?"+":"")+v, neg=v=>v==null?null:-v;
  let L=null,Ld=null,labs=["",""],series=[],legend=[],pin=null;
  if(d&&mk==="ats"){L=d.awayBetsPct;Ld=d.awayDollarsPct;labs=[[A,`${A} ${sg(d.awaySpread)}`,AWAY_C],[H,`${H} ${sg(neg(d.awaySpread))}`,HOME_C]];
    series=[{color:AWAY_C,dash:true,open:d.awaySpreadOpen,now:d.awaySpread,fmt:sg},{color:HOME_C,open:neg(d.awaySpreadOpen),now:neg(d.awaySpread),fmt:sg}];
    legend=[[AWAY_C,`${A} open ${sg(d.awaySpreadOpen)}${d.awayOpenJuice!=null?", "+d.awayOpenJuice:""}`],[HOME_C,`${H} open ${sg(neg(d.awaySpreadOpen))}${d.homeOpenJuice!=null?", "+d.homeOpenJuice:""}`]];
    pin=pb.pinnacle&&{lean:pb.pinnacle.atsLean,text:pb.pinnacle.ats,move:pb.pinnacle.atsMove};}
  if(d&&mk==="ou"){L=d.overBetsPct==null?null:100-d.overBetsPct;Ld=d.overDollarsPct==null?null:100-d.overDollarsPct;labs=[["",`Under ${d.total??"—"}`,T.dim],["",`Over ${d.total??"—"}`,T.chrome]];
    series=[{color:T.chrome,open:d.totalOpen,now:d.total,fmt:v=>v}];
    legend=[[T.chrome,`total open ${d.totalOpen??"—"}${d.openJuice!=null?", "+d.openJuice:""}`]];
    pin=pb.pinnacle&&{lean:pb.pinnacle.ouLean,text:pb.pinnacle.ou,move:pb.pinnacle.ouMove};}
  if(d&&mk==="ml"){L=d.awayBetsPct;Ld=d.awayDollarsPct;labs=[[A,`${A} ${sg(d.awayML)}`,AWAY_C],[H,`${H} ${sg(d.homeML)}`,HOME_C]];
    series=[{color:AWAY_C,dash:true,open:d.awayMLOpen,now:d.awayML,fmt:sg},{color:HOME_C,open:d.homeMLOpen,now:d.homeML,fmt:sg}];
    legend=[[AWAY_C,`${A} open ${sg(d.awayMLOpen)}`],[HOME_C,`${H} open ${sg(d.homeMLOpen)}`]];}
  const lc=mk==="ou"?"rgba(143,0,255,0.4)":`${AWAY_C}AA`, rc=mk==="ou"?"rgba(143,0,255,0.9)":`${HOME_C}AA`;
  const lab={fontSize:12,color:T.dim,margin:"11px 0 5px"};
  return <div>
    <Panel title="PUBLIC BETTING" right={<span style={{display:"flex",gap:4}}>{[["ats","ATS"],["ou","O/U"],["ml","ML"]].map(([k,t])=>
      <button key={k} onClick={()=>setMk(k)} style={{padding:"4px 10px",border:`1px solid ${mk===k?T.chrome:T.line}`,background:mk===k?"rgba(143,0,255,0.25)":"none",color:mk===k?T.chrome:T.dim,fontSize:11,cursor:"pointer"}}>{t}</button>)}</span>}>
      {(!d||L==null)?<div style={{fontSize:12,color:T.dim,padding:"16px 0"}}>{pb.source?`${pb.source} has no split posted for this market yet.`:"Neither Action Network nor DraftKings has posted splits for this game yet (they usually appear a day or two before the start)."}</div>:<>
        <div style={lab}>bets</div><SplitBar l={L} lc={lc} rc={rc}/>
        {Ld!=null&&<><div style={lab}>dollars</div><SplitBar l={Ld} lc={lc} rc={rc}/></>}
        <div style={{display:"flex",justifyContent:"space-between",fontSize:14,fontFamily:F.d,marginTop:10}}><span style={{color:labs[0][2]}}>{labs[0][1]}</span><span style={{color:labs[1][2]}}>{labs[1][1]}</span></div>
        {mk==="ml"&&d.drawBetsPct!=null&&<div style={{fontSize:11,color:T.dim,textAlign:"center",marginTop:4}}>draw: {d.drawBetsPct}% of bets{d.drawDollarsPct!=null?` · ${d.drawDollarsPct}% of money`:""} (bars split the rest between the two sides)</div>}
        {pb.source&&<div style={{fontSize:10,color:T.faint,textAlign:"center",marginTop:4}}>splits: {splitNote(pb.source)}</div>}
        <div style={{...lab,marginTop:18}}>line movement <span style={{color:T.faint}}>open → now</span></div>
        <MoveChart series={series}/>
        <div style={{display:"flex",gap:14,flexWrap:"wrap",justifyContent:"center",fontSize:11,color:T.dim,marginTop:4}}>{legend.map(([c,t],i)=><span key={i}><span style={{color:c}}>● </span>{t}</span>)}</div>
        <div style={{fontSize:10,color:T.faint,textAlign:"center",marginTop:5}}>Intraday line history isn't sourced, so only open and current are plotted.</div>
      </>}
      {pin&&(pin.lean||pin.text)&&<div style={{marginTop:16,paddingTop:12,borderTop:`1px solid ${T.line}`}}>
        <div style={{fontFamily:F.d,fontSize:11,letterSpacing:2,color:T.chrome,marginBottom:6}}>PINNACLE REPORT</div>
        {pin.lean&&<div style={{fontSize:13,color:"#fff",marginBottom:4}}>● {pin.lean}</div>}
        {pin.text&&<div style={{fontSize:12,color:T.dim}}>{pin.text}</div>}
        {pin.move&&<div style={{fontSize:12,color:T.dim,marginTop:2}}>movement: {pin.move}</div>}
      </div>}
    </Panel>
    <Panel title="SIGNALS"><SignalList list={signals.list}/></Panel>
    {md.sources&&md.sources.length>0&&<div style={{fontSize:10,color:T.faint,marginTop:10}}>sources: {md.sources.join(" · ")}</div>}
  </div>;
}

// ─── SETUP SCREEN ────────────────────────────────────────────────────────────
// ─── LIVE SCORES: the chosen sport's games right now, else every game today ─────────
const etTime = iso => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? d.toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }) + " ET" : ""; };
// today's board for a tab (or one league of it): live scores, every 30 s while a game is on, else every 2 min
function useBoardRows(sport, league = null) {
  const [st, setSt] = useState({ sport, rows: null, err: null, at: 0 });
  useEffect(() => {
    let alive = true, timer = null;
    const pull = async () => {
      if (typeof document !== "undefined" && document.hidden) { timer = setTimeout(pull, 15000); return; }
      // the sports day (rolls over at 6 AM ET, so last night's late games stay up until morning) and today's date
      const R = ROUTES[sport], days = [...new Set([sportsDay(0), ymd(new Date())])], keep = new Set([sportsDayISO(0), etDay()]);
      const jobs = [];
      for (const day of days) for (const lg of (R ? await leaguesOn(sport, day).catch(() => R.core || R.leagues) : [])) if (!league || lg === league) jobs.push([lg, day]);
      const res = await pool(jobs, 8, ([lg, day]) => board(sport, lg, day).then(j => liveBoard(j, sport).map(x => ({ ...x, slug: lg, league: x.league || leagueName(sport, lg) }))).catch(() => null));
      if (jobs.length === 0) res.push([]);                  // nothing on today anywhere in the tab: an empty board, not an error
      if (!alive) return;
      const ok = res.filter(Boolean), seen = new Set();
      const rows = ok.flat().filter(r => !seen.has(r.id) && seen.add(r.id) && (!r.date || keep.has(etISO(r.date)) || r.state === "in"))
        .sort((a, b) => String(a.date).localeCompare(String(b.date)));
      setSt({ sport: `${sport}|${league || ""}`, rows, err: ok.length ? null : "Couldn't reach the scores routes. Retrying.", at: Date.now() });
      timer = setTimeout(pull, rows.some(r => r.state === "in") ? 30000 : 120000);
    };
    setSt({ sport: `${sport}|${league || ""}`, rows: null, err: null, at: 0 });
    pull();
    return () => { alive = false; clearTimeout(timer); };
  }, [sport, league]);
  return { rows: st.sport === `${sport}|${league || ""}` ? st.rows : null, err: st.err };
}
function LiveScores({ sport, league = null, onPick, onFinal, onBox, dense = false }) {
  const cart = useCart(), inCart = new Set(cart.map(x => x.key));
  const st = useBoardRows(sport, league);
  const cfg = SPORT_CFG[sport], rows = st.rows, label = (league && itemLabel(sport, league)) || cfg.label;
  // every game today: live ones first, then the ones still to start (by start time), then the finals
  const live = (rows || []).filter(r => r.state === "in"), byT = (a, b) => String(a.date).localeCompare(String(b.date));
  const show = [...live, ...(rows || []).filter(r => r.state === "pre").sort(byT), ...(rows || []).filter(r => r.state === "post").sort(byT)];
  const what = sport === "Tennis" ? "matches" : sport === "MMA" ? "fights" : "games", one = { matches: "match", fights: "fight", games: "game" }[what];
  // one side of a game: the name takes the room left and trims with "…"; the score (or each set) never moves or overlaps
  // the + next to a team: its moneyline onto the slip (to Kalshi); tap again to take it off
  const plus = (r, which) => {
    if (r.state === "post") return null;
    const leg = legFromRow({ ...r, sport, league: r.slug, title: sport === "Tennis" || sport === "MMA" ? r.league : "" }, { market: "ml", side: which }), on = inCart.has(pickKey(leg)), nm = r[which].full || r[which].name;
    return <button aria-label={on ? `take ${nm} off the slip` : `add ${nm} to the slip`} aria-pressed={on} title={on ? "On your slip: tap to take it off" : "Add to your Kalshi slip"}
      onClick={e => { e.stopPropagation(); cartToggle(leg); }} onKeyDown={e => e.stopPropagation()}
      style={{ flexShrink: 0, width: 22, height: 22, padding: 0, display: "inline-grid", placeItems: "center", border: `1px solid ${on ? NEON.teal : T.chrome}88`, background: on ? "rgba(23,242,208,.18)" : "rgba(143,0,255,.14)", color: on ? NEON.teal : "#fff", fontFamily: F.d, fontSize: on ? 11 : 14, lineHeight: 1, cursor: "pointer" }}>{on ? "✓" : "+"}</button>;
  };
  const side = (x, r, which) => {
    const sets = String(x.score || "").split(" ").filter(Boolean), tennis = sport === "Tennis" && sets.length > 1;
    return <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 10, alignItems: "center" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, fontSize: 12, color: x.win ? "#fff" : r.state === "post" ? T.dim : T.ink, fontWeight: x.win ? 700 : 400 }}>
        {x.abbr && <span style={{ fontFamily: F.d, fontWeight: 700, letterSpacing: 1, flexShrink: 0 }}>{x.abbr}</span>}
        <span style={{ minWidth: 0, overflowWrap: "break-word", lineHeight: 1.3, color: x.abbr ? T.dim : undefined }} title={x.full || x.name}>{x.name}</span>
        {x.win && r.state === "post" && <span style={{ color: NEON.green, flexShrink: 0 }}>✓</span>}
        {plus(r, which)}
      </div>
      {tennis
        ? <div style={{ display: "grid", gridAutoFlow: "column", gridAutoColumns: "16px", gap: 2, fontFamily: F.d, fontSize: 13, fontWeight: 700, textAlign: "center", color: r.state === "in" ? "#fff" : x.win ? "#fff" : T.dim }}>{sets.map((v, i) => <span key={i}>{v}</span>)}</div>
        : <span style={{ fontFamily: F.d, fontSize: 14, fontWeight: 700, color: r.state === "in" ? "#fff" : x.win ? "#fff" : T.dim, whiteSpace: "nowrap", textAlign: "right" }}>{x.score}</span>}
    </div>;
  };
  return <Panel title={live.length ? `LIVE NOW · ${live.length}` : "TODAY'S " + what.toUpperCase()} right={`${label}${rows ? ` · ${show.length} today` : ""}`} color={live.length ? NEON.red : T.chrome}>
    {!rows && !st.err && <div style={{ fontSize: 12, color: T.dim }}>Loading the {label} scoreboard…</div>}
    {st.err && <div style={{ fontSize: 12, color: "#FF8095" }}>{st.err}</div>}
    {rows && !show.length && !st.err && <div style={{ fontSize: 12, color: T.dim }}>No {label} {what} today.</div>}
    {show.some(r => r.state !== "post") && <div style={{ fontSize: 10, color: T.faint, marginBottom: 8, lineHeight: 1.5 }}>Tap <b style={{ color: T.ink }}>+</b> next to a team to put it on your Kalshi slip.</div>}
    {show.length > 0 && dense && <div style={{ display: "grid", maxHeight: 620, overflowY: "auto", borderTop: `1px solid ${T.line}` }}>
      {show.map(r => { const fin = r.state === "post" && !!onFinal, c = r.state === "in" ? NEON.red : r.state === "post" ? NEON.green : T.chrome;
        const act = (t, fn, col = T.chrome) => <button key={t} onClick={fn} style={{ padding: "5px 7px", border: `1px solid ${col}66`, background: "none", color: col === T.chrome ? T.ink : "#fff", fontFamily: F.d, fontSize: 9, letterSpacing: 1, cursor: "pointer", whiteSpace: "nowrap" }}>{t}</button>;
        return <div key={r.id} style={{ display: "grid", gridTemplateColumns: "58px minmax(0,1fr) auto", gap: 10, alignItems: "center", padding: "8px 2px", borderBottom: `1px solid ${T.line}`, borderLeft: `2px solid ${r.state === "pre" ? "transparent" : c}`, paddingLeft: 8 }}>
          <div style={{ minWidth: 0, fontSize: 10, lineHeight: 1.35 }}>
            <div style={{ color: c, fontFamily: F.d, overflowWrap: "anywhere" }}>{r.state === "in" ? `● ${r.detail || "LIVE"}` : r.state === "post" ? (r.detail || "Final") : (etTime(r.date) || r.detail).replace(" ET", "")}</div>
            {(manyLeagues(sport) || sport === "Tennis" || sport === "MMA") && r.league && <div style={{ color: T.faint, overflowWrap: "anywhere" }}>{r.league}</div>}
          </div>
          <div style={{ minWidth: 0, display: "grid", gap: 3 }}>{side(r.away, r, "away")}{side(r.home, r, "home")}</div>
          <div style={{ display: "grid", gap: 4 }}>
            {r.state === "post" ? (fin ? act("FINAL ▸", () => onFinal(r), NEON.green) : null) : <>{onPick && act("SIM ▸", () => onPick(r))}{r.state === "in" && onBox && act("BOX ▸", () => onBox(r), NEON.red)}</>}
          </div>
        </div>; })}
    </div>}
    {show.length > 0 && !dense && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(230px,1fr))", gap: 8, maxHeight: 560, overflowY: "auto" }}>
      {show.map(r => { const fin = r.state === "post" && !!onFinal, two = r.state === "in" && !!onBox, can = !two && ((onPick && r.state !== "post") || fin), go = () => (fin ? onFinal(r) : onPick(r));
        return <div key={r.id} role={can ? "button" : undefined} tabIndex={can ? 0 : undefined} title={fin ? "Open the final report" : can ? "Open the full simulation" : undefined}
        onClick={can ? go : undefined} onKeyDown={can ? e => { if (e.key === "Enter") go(); } : undefined}
        style={{ border: `1px solid ${r.state === "in" ? NEON.red + "88" : r.state === "post" ? NEON.green + "88" : T.line}`, background: r.state === "post" ? "rgba(43,255,136,.05)" : "rgba(14,4,26,.6)", padding: "8px 10px", display: "grid", gap: 3, cursor: can ? "pointer" : "default" }}>
        <div style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", gap: 8, fontSize: 10, letterSpacing: 1 }}>
          <span style={{ color: r.state === "in" ? NEON.red : r.state === "post" ? NEON.green : T.chrome, fontFamily: F.d, whiteSpace: "nowrap" }}>{r.state === "in" ? `● ${r.detail || "LIVE"}` : r.state === "post" ? (r.detail || "Final") : etTime(r.date) || r.detail}</span>
          <span style={{ color: T.faint, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0, textAlign: "right" }}>{[manyLeagues(sport) || sport === "Tennis" || sport === "MMA" ? r.league : "", r.note].filter(Boolean).join(" · ")}</span>
        </div>
        {side(r.away, r, "away")}
        {side(r.home, r, "home")}
        {can && <div style={{ fontSize: 9, color: fin ? NEON.green : T.faint, letterSpacing: 1.5, textAlign: "right" }}>{fin ? "FINAL REPORT ▸" : "SIMULATE ▸"}</div>}
        {two && <div style={{ display: "grid", gridTemplateColumns: onPick ? "repeat(2,minmax(0,1fr))" : "minmax(0,1fr)", gap: 6, marginTop: 4 }}>
          {onPick && <button onClick={() => onPick(r)} style={{ padding: "7px 4px", border: `1px solid ${T.line}`, background: "rgba(143,0,255,.14)", color: T.ink, fontFamily: F.d, fontSize: 10, letterSpacing: 1.5, cursor: "pointer", whiteSpace: "nowrap" }}>SIMULATE ▸</button>}
          <button onClick={() => onBox(r)} style={{ padding: "7px 4px", border: `1px solid ${NEON.red}88`, background: "rgba(255,51,85,.10)", color: "#fff", fontFamily: F.d, fontSize: 10, letterSpacing: 1.5, cursor: "pointer", whiteSpace: "nowrap" }}>BOX SCORE ▸</button>
        </div>}
      </div>; })}
    </div>}
    {rows && <div style={{ fontSize: 10, color: T.faint, marginTop: 8 }}>{live.length ? `${live.length} live, ${show.length - live.length} more ${show.length - live.length === 1 ? one : what} today. Updates every 30 seconds.` : "Updates every 2 minutes."}</div>}
  </Panel>;
}
// ─── SPORTSBOOK VIEWS: Terminal, Feed and Arena (the three renditions), built on the same data as everything else ───
// this device's Kalshi key (only usable, never readable), for the slip and cash-out on the home views
function useKal() {
  const [kal, setKal] = useState(null), [me, setMe] = useState(null);
  useEffect(() => { let on = true; api("GET", "me").then(j => { if (!on) return; setMe(j.username || null); return j.username ? savedKey(j.username) : null; }).then(k => on && setKal(k || null)).catch(() => {}); return () => { on = false; }; }, []);
  return { kal, me };
}
// the slate's ranking for the tab (or league) on screen: from the 20-minute cache, else scanned once
const _rankMemo = new Map();
const rankedOf = rec => { const k = `${rec.data.sport}|${rec.t}`; if (!_rankMemo.has(k)) { _rankMemo.clear(); try { const R = rankSlate(rec.data.games, rec.data.sport); R.liveBase = liveBase(rec.data.live || [], rec.data.sport); _rankMemo.set(k, R); } catch (_) { _rankMemo.set(k, null); } } return _rankMemo.get(k); };
function useHomeSlate(sport, league, on) {
  const [st, setSt] = useState({ id: null, ranked: null, loading: false, err: null });
  useEffect(() => {
    if (!on || isIndiv(sport) || isField(sport)) { setSt({ id: null, ranked: null, loading: false, err: null }); return; }
    const id = slateIdOf(sport, league), hit = peekSlate(id);
    if (hit) { setSt({ id, ranked: rankedOf(hit), loading: false, err: null }); return; }
    let alive = true;
    setSt({ id, ranked: null, loading: true, err: null });
    getSlate(id).then(rec => alive && setSt({ id, ranked: rankedOf(rec), loading: false, err: null })).catch(e => alive && setSt({ id, ranked: null, loading: false, err: e.message || "Couldn't scan the slate." }));
    return () => { alive = false; };
  }, [sport, league, on]);
  return st;
}
// live context for the board's games in progress: each one's summary (fouls, foul trouble, injury reports, the scoring
// run) every 45 seconds, up to 12 games, and Kalshi's live markets (for the spread and total lines) every 10 seconds
function useLiveContext(rows, sport, kal) {
  const live = (rows || []).filter(r => r.state === "in" && r.slug).slice(0, 12), ids = live.map(r => r.id).join(",");
  const [box, setBox] = useState({}), [ev, setEv] = useState({});
  useEffect(() => {
    if (!live.length || !ROUTES[sport]) return;
    let alive = true, timer = null;
    const pull = async () => {
      if (!(typeof document !== "undefined" && document.hidden)) {
        const got = await pool(live, 4, async r => { try { const j = await getJSON(summaryUrl(sport, r.slug, r.id)); return [r.id, liveExtras(j, liveFeed(j, sport), sport)]; } catch (_) { return [r.id, null]; } });
        if (alive) setBox(o => ({ ...o, ...Object.fromEntries(got.filter(([, v]) => v)) }));
      }
      if (alive) timer = setTimeout(pull, 45000);
    };
    pull();
    return () => { alive = false; clearTimeout(timer); };
  }, [sport, ids]);
  const env = (kal || PUBLIC_KAL).env, series = [...new Set(live.flatMap(r => ["ml", "spread", "total"].map(k => seriesFor(sport, r.slug, k))).filter(Boolean))], skey = series.join(",");
  useEffect(() => {
    if (!series.length) return;
    let alive = true;
    const pull = () => { series.forEach(s => delete _kx[`${env}|${s}`]); Promise.all(series.map(s => kalshiEvents(env, s).then(e => [s, e]))).then(r => alive && setEv(Object.fromEntries(r))); };
    pull(); const t = setInterval(pull, 10000);
    return () => { alive = false; clearInterval(t); };
  }, [env, skey]);
  // the books' live prices (every minute; the data job refreshes them every ~5): what live edges are measured against
  const [lbt, setLbt] = useState(0);
  useEffect(() => {
    if (!live.length) return;
    let alive = true; const pull = () => loadLiveOdds(sport).then(() => alive && setLbt(Date.now())).catch(() => null);
    pull(); const t = setInterval(pull, 60e3);
    return () => { alive = false; clearInterval(t); };
  }, [sport, ids]);
  return useMemo(() => {
    const out = {};
    for (const r of live) {
      let snap = null;   // Kalshi's prices: shown on the buttons to bet and tail there, never used for an edge
      try { snap = Object.keys(ev).length ? snapGame({ sport, league: r.slug, date: r.date, day: etISO(r.date), away: r.away, home: r.home }, ev) : null; } catch (_) { snap = null; }
      out[r.id] = { box: box[r.id] || null, snap, books: liveBooksFor(sport, r.id)?.c || null };
    }
    return out;
  }, [ids, box, ev, sport, lbt]);
}
// the board: today's games (live, upcoming, finals) joined to the slate's prices and sim, every side a leg for the slip
const MK_OF = { ML: "ml", SPR: "spread", TOT: "total" };
function boardGames(rows, ranked, sport, liveCtx = {}) {
  const recs = ranked?.rows || [], used = new Set(), out = [];
  const asRow = (row, rec) => row ? { ...row, sport, league: row.slug, title: sport === "Tennis" || sport === "MMA" ? row.league : "" }
    : { id: rec.eventId, sport, league: rec.league, date: rec.date, state: "pre", title: "", away: { name: rec.md.away.name, full: rec.md.away.name, abbr: rec.md.away.abbr }, home: { name: rec.md.home.name, full: rec.md.home.name, abbr: rec.md.home.abbr } };
  const build = (row, rec) => {
    const R = asRow(row, rec), m = rec?.mkt || {}, bet = k => (rec?.bets || []).find(b => b.key === k) || null, dflt = rec?.live ? null : -110;   // live: Kalshi's price only
    const side = (market, sd, line, odds, key, label) => ({ leg: legFromRow(R, { market, side: sd, line }), odds, bet: key ? bet(key) : null, label });
    const cols = [];
    cols.push({ t: "SPREAD", a: m.awaySpread != null ? side("spread", "away", m.awaySpread, m.awaySpreadOdds ?? dflt, "sp-away", fmtLine(m.awaySpread)) : null, h: m.awaySpread != null ? side("spread", "home", -m.awaySpread, m.homeSpreadOdds ?? dflt, "sp-home", fmtLine(-m.awaySpread)) : null });
    cols.push({ t: "TOTAL", a: m.total != null ? side("total", "over", m.total, m.overOdds ?? dflt, "tot-over", `O ${m.total}`) : null, h: m.total != null ? side("total", "under", m.total, m.underOdds ?? dflt, "tot-under", `U ${m.total}`) : null });
    cols.push({ t: "MONEYLINE", a: side("ml", "away", null, m.awayML ?? null, "ml-away", R.away.abbr || R.away.name), h: side("ml", "home", null, m.homeML ?? null, "ml-home", R.home.abbr || R.home.name) });
    return { id: R.id, row: row || null, rec: rec || null, R, cols, state: row ? row.state : "pre", date: R.date, grade: rec?.grade || null, pick: rec?.status === "bet" ? rec.pick : null, liveInfo: rec?.info || null };
  };
  for (const row of rows || []) {
    if (row.state === "post") continue;
    const rec = recs.find(r => r.eventId && String(r.eventId) === String(row.id)) || recs.find(r => !r.eventId && r.md.away.abbr === row.away.abbr && r.md.home.abbr === row.home.abbr) || null;
    if (rec) used.add(rec);
    const lb = row.state === "in" ? (ranked?.liveBase || []).find(x => (x.eventId && x.eventId === String(row.id)) || (x.away === row.away.abbr && x.home === row.home.abbr)) : null;
    out.push(build(row, row.state === "pre" ? rec : lb ? livePrice(lb, row, sport, liveCtx[row.id] || {}) : null));
  }
  for (const rec of recs) if (!used.has(rec) && rec.eventId) out.push(build(null, rec));   // the slate's next day (tomorrow's games)
  const rank = g => (g.state === "in" ? 0 : 1);
  return out.sort((a, b) => rank(a) - rank(b) || String(a.date).localeCompare(String(b.date)));
}
const GRADE_C = g => (g === "A" ? NEON.green : g === "B" ? T.chrome : g === "C" ? NEON.gold : T.faint);
// one price button: Kalshi's price when Kalshi lists that exact bet, else the posted line; tap = on / off the slip
function PriceBtn({ s, k, inCart, compact = false }) {
  if (!s) return <div style={{ padding: compact ? "6px 2px" : "8px", border: `1px dashed ${T.line}`, color: T.faint, fontSize: 11, textAlign: "center" }}>–</div>;
  const on = inCart.has(pickKey(s.leg)), kp = k && k.ok ? k : null;
  const price = kp ? fmtAm(kp.am) : s.odds != null ? fmtOdds(s.odds) : "";
  // v7: a model-vs-price gap is not a bet (pre-game or live), so the board no longer lights it up as one
  const edge = s.bet && kp ? Math.round((s.bet.wc - kp.price) * 100) : null, hot = false;
  const nm = legLabel(s.leg);
  return <button onClick={() => cartToggle(s.leg)} aria-pressed={on} aria-label={`${on ? "take off the slip" : "add to the slip"}: ${nm}`} title={kp ? `Kalshi ${cents(kp.price)}${s.bet ? ` · ${s.bet.live ? "live algo" : "sim"} ${Math.round(s.bet.wc * 100)}%` : ""}` : s.odds != null ? "posted line (Kalshi prices it on the slip)" : "Kalshi prices it on the slip"}
    style={{ display: "grid", gridTemplateColumns: compact ? "minmax(0,1fr)" : "minmax(0,1fr) auto", gap: compact ? 2 : 4, alignItems: "center", width: "100%", padding: compact ? "5px 5px" : "8px", border: `1px solid ${on ? NEON.teal : hot ? NEON.green : T.line}`, background: on ? "rgba(23,242,208,.16)" : hot ? "rgba(43,255,136,.08)" : "rgba(9,2,17,.6)", boxShadow: hot && !on ? `0 0 10px ${NEON.green}55` : "none", color: T.ink, fontFamily: F.m, fontSize: compact ? 11 : 12, cursor: "pointer", textAlign: "left" }}>
    <span style={{ minWidth: 0, overflowWrap: "anywhere", fontSize: compact ? 10 : undefined, color: compact ? T.dim : undefined }}>{s.label}</span>
    <b style={{ color: kp ? NEON.teal : "#fff", whiteSpace: "nowrap" }}>{price || "+"}</b>
  </button>;
}
// the line under a board column (Dec 14: books only). Pre-game: the v7 price gap at the best book. Live: the in-game
// model against the books' live fair price (5+ points = live practice). Kalshi's prices stay on the buttons to bet and
// tail there; they never make an edge.
const edgeLine = col => {
  const sides = [col.a, col.h].filter(s => s?.bet), pc = x => `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1)}%`;
  if (!sides.length) return null;
  if (sides[0].bet.live) {
    const lv = sides.filter(s => s.bet.bookFair != null).map(s => ({ s, v: Math.round((s.bet.wc - s.bet.bookFair) * 100) })).sort((x, y) => y.v - x.v)[0];
    if (!lv) { const b = sides.map(s => s.bet).sort((x, y) => y.wc - x.wc)[0]; return { t: `live algo ${Math.round(b.wc * 100)}% · no live book price`, c: T.faint }; }
    const b = lv.s.bet;
    return lv.v >= V7.liveEdge ? { t: `LIVE PRACTICE · ${lv.s.label} · live algo ${Math.round(b.wc * 100)}% vs books ${Math.round(b.bookFair * 100)}% (+${lv.v}) · ${fmtOdds(b.bookOdds)}${b.book ? ` ${b.book}` : ""} (not a bet)`, c: NEON.teal }
      : { t: `live algo ${Math.round(b.wc * 100)}% vs books ${Math.round(b.bookFair * 100)}% · no edge (live needs +${V7.liveEdge})`, c: T.faint };
  }
  const g = sides.filter(s => s.bet.mev != null).sort((x, y) => y.bet.mev - x.bet.mev)[0];
  if (!g) { const b = sides.map(s => s.bet).sort((x, y) => (y.edge ?? 0) - (x.edge ?? 0))[0]; return { t: `sim ${Math.round(b.wc * 100)}% · no fresh book price`, c: T.faint }; }
  const b = g.bet, on = b.mev >= V7.minGap && b.mev <= V7.maxGap;
  return { t: `${on ? (b.bar ? (b.practice ? "PRACTICE · " : "") : "PICK · ") : ""}${g.label} · gap ${pc(b.mev)} vs the books' fair${b.book ? ` at ${b.book}` : ""}`, c: on && !b.bar ? NEON.green : on && b.practice ? NEON.teal : T.faint };
};
// the Kalshi price of every side on the board (public prices: no key needed to look). One object, so the price
// lookups don't restart on every render.
const PUBLIC_KAL = { env: "live" };
function useBoardPrices(games, kal) {
  const legs = games.flatMap(g => g.cols.flatMap(c => [c.a?.leg || null, c.h?.leg || null]));
  const ks = useKalshiMap(kal || PUBLIC_KAL, true, legs);
  let i = 0;
  return games.map(g => g.cols.map(() => ({ a: ks[i++], h: ks[i++] })));
}
const statusTxt = g => (g.state === "in" ? `● ${g.row?.detail || "LIVE"}` : etTime(g.date) ? `${etDayLabel(g.date) !== etDayLabel(new Date().toISOString()) ? etDayLabel(g.date) + " · " : ""}${etTime(g.date)}` : "");
// what the live price is reading beyond the score and clock: the ball, foul trouble (they move the number), and the
// scoring run, fouls and injury reports (shown, no weight)
function LiveInputs({ info, away, home }) {
  const bits = [...info.adj];
  if (info.fouls) bits.push(`fouls ${away} ${info.fouls.a} · ${home} ${info.fouls.h}`);
  if (info.run && (info.run.a || info.run.h)) bits.push(`run ${away} ${info.run.a}-${info.run.h} ${home}${info.run.since ? ` since ${info.run.since}` : ""} (shown, no weight)`);
  if (!bits.length && !info.injuries.length) return null;
  return <div style={{ marginTop: 4, fontSize: 10, color: T.dim, lineHeight: 1.5, overflowWrap: "anywhere" }}>
    {bits.length > 0 && <div><span style={{ color: T.faint }}>LIVE INPUTS · </span>{bits.join(" · ")}</div>}
    {info.injuries.slice(0, 2).map((x, i) => <div key={i} style={{ color: NEON.gold }}>⚠ injury report{x.side ? ` (${x.side === "home" ? home : away})` : ""}: {x.text}</div>)}
  </div>;
}
function OddsBoard({ games, prices, inCart, onPick, onBox, compact = false, kal = null }) {
  if (!games.length) return null;
  const head = { fontFamily: F.d, fontSize: 9, letterSpacing: 2, color: T.faint };
  const cols = compact ? "minmax(64px,1fr) repeat(3,minmax(74px,1fr))" : "minmax(130px,1.4fr) repeat(3,minmax(92px,1fr))";
  return <div style={{ overflowX: "auto" }}>
    <div style={{ minWidth: compact ? 330 : 440 }}>
      <div style={{ display: "grid", gridTemplateColumns: cols, gap: 8, padding: "6px 2px", ...head }}><span>GAME</span><span>SPREAD</span><span>TOTAL</span><span>{compact ? "ML" : "MONEYLINE"}</span></div>
      {games.map((g, gi) => { const pr = prices[gi] || [], live = g.state === "in", sc = x => (live && g.row ? <b style={{ color: "#fff", marginLeft: "auto" }}>{x.score}</b> : null);
        const el = [0, 1, 2].map(c => edgeLine(g.cols[c], pr[c]?.a, pr[c]?.h)).filter(Boolean).sort((x, y) => (y.c === NEON.green) - (x.c === NEON.green))[0];
        return <div key={g.id} style={{ padding: "10px 2px", borderTop: `1px solid ${T.line}` }}>
          <div style={{ display: "grid", gridTemplateColumns: cols, gap: 8, alignItems: "center" }}>
            <div style={{ minWidth: 0, display: "grid", gap: 6 }}>
              <span style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", fontFamily: F.d, fontSize: 9, letterSpacing: 1, color: live ? NEON.red : T.chrome }}><span style={{ overflowWrap: "anywhere" }}>{statusTxt(g)}</span>{g.grade && <span title="the slate's grade" style={{ padding: "1px 5px", border: `1px solid ${GRADE_C(g.grade)}`, color: GRADE_C(g.grade), fontWeight: 900 }}>{g.grade}</span>}</span>
              {[g.R.away, g.R.home].map((x, i) => <span key={i} style={{ display: "flex", gap: 6, alignItems: "baseline", minWidth: 0 }}><b style={{ fontFamily: F.d, fontSize: 12 }}>{x.abbr || ""}</b>{!compact && <span style={{ color: T.dim, fontSize: 12, overflowWrap: "anywhere", minWidth: 0 }}>{x.name}</span>}{g.row && sc(g.row[i ? "home" : "away"])}</span>)}
            </div>
            {g.cols.map((c, ci) => <div key={c.t} style={{ display: "grid", gap: 5 }}><PriceBtn s={c.a} k={pr[ci]?.a} inCart={inCart} compact={compact}/><PriceBtn s={c.h} k={pr[ci]?.h} inCart={inCart} compact={compact}/></div>)}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8, marginTop: 6, fontSize: 10 }}>
            <span style={{ color: el?.c || T.faint, overflowWrap: "anywhere" }}>{el?.t || (live ? "live: Kalshi's price" : g.rec ? "" : "no posted line yet")}</span>
            <span style={{ display: "flex", gap: 6 }}>
              {onPick && <button onClick={() => onPick(g.row || { away: { name: g.R.away.name }, home: { name: g.R.home.name } })} style={{ padding: "3px 7px", border: `1px solid ${T.line}`, background: "none", color: T.dim, fontFamily: F.d, fontSize: 9, letterSpacing: 1, cursor: "pointer" }}>SIM ▸</button>}
              {live && onBox && g.row && <button onClick={() => onBox(g.row)} style={{ padding: "3px 7px", border: `1px solid ${NEON.red}88`, background: "none", color: "#fff", fontFamily: F.d, fontSize: 9, letterSpacing: 1, cursor: "pointer" }}>BOX ▸</button>}
            </span>
          </div>
          {live && g.liveInfo && <LiveInputs info={g.liveInfo} away={g.R.away.abbr} home={g.R.home.abbr}/>}
          <GameMarkets leg={g.cols[2].a?.leg} kal={kal} inCart={inCart}/>
        </div>; })}
    </div>
  </div>;
}
function Ticker({ rows, onBox, onPick }) {
  if (!rows?.length) return null;
  return <div style={{ display: "flex", overflowX: "auto", marginTop: 10, border: `1px solid ${T.line}`, background: T.panel }}>
    {rows.map(r => { const c = r.state === "in" ? NEON.red : r.state === "post" ? NEON.green : T.chrome, go = r.state === "in" ? () => onBox && onBox(r) : r.state === "pre" ? () => onPick && onPick(r) : null;
      return <button key={r.id} onClick={go || undefined} style={{ flex: "0 0 auto", display: "grid", gap: 2, padding: "7px 14px", border: "none", borderRight: `1px solid ${T.line}`, background: "none", color: T.ink, fontFamily: F.m, fontSize: 11, textAlign: "left", cursor: go ? "pointer" : "default" }}>
        <span style={{ color: c, fontFamily: F.d, fontSize: 9, letterSpacing: 1, whiteSpace: "nowrap" }}>{r.state === "in" ? `● ${r.detail || "LIVE"}` : r.state === "post" ? (r.detail || "FINAL") : etTime(r.date)}</span>
        <span style={{ whiteSpace: "nowrap" }}>{r.away.abbr || r.away.name} <b>{r.away.score}</b></span>
        <span style={{ whiteSpace: "nowrap" }}>{r.home.abbr || r.home.name} <b>{r.home.score}</b></span>
      </button>; })}
  </div>;
}
const railBtn = (t, sub, fn, c = T.chrome, off = false) => <button key={t} onClick={() => fn && fn()} disabled={off} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 6, width: "100%", padding: "9px 10px", marginTop: 6, border: `1px solid ${c}66`, background: `${c}14`, color: "#fff", fontFamily: F.d, fontSize: 10, letterSpacing: 1.5, cursor: off ? "not-allowed" : "pointer", opacity: off ? .5 : 1, textAlign: "left" }}><span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{t}<span style={{ display: "block", fontFamily: F.m, fontSize: 10, letterSpacing: 0, color: T.dim, marginTop: 2 }}>{sub}</span></span><span style={{ color: c }}>▸</span></button>;
// the slip, right on the page (the same slip as the corner and NEW SLIP)
function PageSlip({ kal, onPlaced, onTools }) {
  return <div className="bb-pageslip"><NewSlip kal={kal} onTools={onTools} onPlaced={onPlaced}/></div>;
}

// ─── EVERY KALSHI MARKET ON A GAME: winner, spreads and totals at every line, halves and quarters, every player prop.
// Found through the game's code on Kalshi in the data job's index of every open sports market; priced live (YES and NO)
// one series at a time; any side taps onto the slip, which buys it on Kalshi.
let _kxIndex = null;
const kalshiIndexEv = () => (_kxIndex = _kxIndex || dataFile("kalshi/sports.json").then(f => f?.ev || []));
function useGameMarkets(leg, env = "live", on = true) {
  const [st, setSt] = useState({ code: null, groups: null });
  const key = leg ? `${leg.sport}|${leg.league}|${leg.eventId}` : "";
  useEffect(() => {
    if (!leg || !on) return;
    let alive = true;
    (async () => {
      const s = seriesFor(leg.sport, leg.league, "ml"), bySeries = s ? { [s]: await kalshiEvents(env, s) } : {};
      const code = kalshiGameCode(leg, bySeries), ev = await kalshiIndexEv();
      if (alive) setSt({ code, groups: gameEvents(ev, code) });
    })().catch(() => alive && setSt({ code: null, groups: [] }));
    return () => { alive = false; };
  }, [key, env, on]);
  return st;
}
// live prices for the groups that are open on screen: one call per series (Kalshi lists every game's markets in it)
function useGroupPrices(groups, env, openSet) {
  const [px, setPx] = useState({});
  const want = (groups || []).filter(g => openSet.has(g.event)), wkey = want.map(g => g.event).join(",");
  useEffect(() => {
    if (!want.length) return;
    let alive = true, timer = null;
    const pull = async () => {
      const res = await pool(want, 6, async g => { const evs = await kalshiEvents(env, g.series); const e = evs.find(x => x.event_ticker === g.event); return [g.event, Object.fromEntries((e?.markets || []).map(m => [m.ticker, m]))]; });
      if (alive) setPx(o => ({ ...o, ...Object.fromEntries(res.filter(Boolean)) }));
      if (alive) timer = setTimeout(pull, 20000);
    };
    pull();
    return () => { alive = false; clearTimeout(timer); };
  }, [wkey, env]);
  return px;
}
const KIND_T = { game: "GAME", periods: "HALVES · QUARTERS · PERIODS", props: "PLAYER PROPS" };
function GameMarkets({ leg, kal = null, startOpen = false, inCart }) {
  const env = kal?.env || "live", { code, groups } = useGameMarkets(leg, env, true);
  const [open, setOpen] = useState(startOpen), [openEv, setOpenEv] = useState(() => new Set()), [q, setQ] = useState("");
  // the game's own markets open first; props open as you tap them
  useEffect(() => { if (groups && openEv.size === 0) setOpenEv(new Set(groups.filter(g => g.kind === "game").map(g => g.event))); }, [groups]);
  const px = useGroupPrices(open ? groups : null, env, openEv);
  if (!groups) return <div style={{ fontSize: 10, color: T.faint, marginTop: 6 }}>Finding this game on Kalshi…</div>;
  if (!groups.length) return null;
  const total = groups.reduce((a, g) => a + g.markets.length, 0), ql = q.trim().toLowerCase();
  const toggleEv = e => setOpenEv(s => { const n = new Set(s); n.has(e) ? n.delete(e) : n.add(e); return n; });
  const sideBtn = (g, m, side) => {
    const mk = px[g.event]?.[m.ticker], p = mk ? sidePrices(mk)[side] : null;
    const l = { ...kalshiLeg({ ...m, sport: leg.sport }), side }, on = inCart.has(pickKey(l));
    return <button key={side} onClick={() => cartToggle(l)} disabled={mk && !p} aria-pressed={on} aria-label={`${on ? "take off the slip" : "add to the slip"}: ${m.sub} ${side.toUpperCase()}`}
      style={{ minWidth: 0, padding: "6px 6px", border: `1px solid ${on ? NEON.teal : T.line}`, background: on ? "rgba(23,242,208,.16)" : "rgba(9,2,17,.6)", color: mk && !p ? T.faint : T.ink, fontFamily: F.m, fontSize: 11, cursor: mk && !p ? "not-allowed" : "pointer", whiteSpace: "nowrap" }}>
      <span style={{ color: T.dim }}>{side.toUpperCase()} </span><b style={{ color: p ? NEON.teal : T.faint }}>{p ? `${Math.round(p * 100)}¢` : mk ? "–" : "…"}</b>{p ? <span style={{ color: T.dim }}> {fmtAm(priceToAm(p))}</span> : null}
    </button>;
  };
  return <div style={{ marginTop: 8 }}>
    <button onClick={() => setOpen(!open)} aria-expanded={open} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8, width: "100%", padding: "8px 10px", border: `1px solid ${NEON.teal}66`, background: "rgba(23,242,208,.06)", color: "#fff", fontFamily: F.d, fontSize: 10, letterSpacing: 1.5, cursor: "pointer", textAlign: "left" }}>
      <span style={{ overflowWrap: "anywhere" }}>ALL KALSHI MARKETS · {total} <span style={{ fontFamily: F.m, letterSpacing: 0, color: T.dim }}>({groups.length} kinds{groups.some(g => g.kind === "props") ? ", player props" : ""})</span></span><span style={{ color: NEON.teal }}>{open ? "▴" : "▾"}</span>
    </button>
    {open && <div style={{ border: `1px solid ${T.line}`, borderTop: "none", padding: 10 }}>
      {groups.some(g => g.kind === "props") && <input aria-label="find a market or player" value={q} onChange={e => setQ(e.target.value)} placeholder="Find a player or market…" style={{ ...fieldStyle(), padding: "8px 10px", fontSize: 12, marginBottom: 8 }}/>}
      {["game", "periods", "props"].map(kind => { const gs = groups.filter(g => g.kind === kind && (!ql || g.name.toLowerCase().includes(ql) || g.markets.some(m => m.sub.toLowerCase().includes(ql)))); if (!gs.length) return null;
        return <div key={kind} style={{ marginTop: 6 }}>
          <div style={{ fontFamily: F.d, fontSize: 9, letterSpacing: 2, color: T.faint, margin: "8px 0 6px" }}>{KIND_T[kind]}</div>
          {gs.map(g => { const isOpen = openEv.has(g.event) || !!ql, ms = ql && !g.name.toLowerCase().includes(ql) ? g.markets.filter(m => m.sub.toLowerCase().includes(ql)) : g.markets;
            return <div key={g.event} style={{ borderTop: `1px solid ${T.line}` }}>
              <button onClick={() => toggleEv(g.event)} aria-expanded={isOpen} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8, width: "100%", padding: "8px 2px", border: "none", background: "none", color: T.ink, fontFamily: F.m, fontSize: 12, cursor: "pointer", textAlign: "left" }}>
                <span style={{ overflowWrap: "anywhere" }}>{g.kind === "game" && !/:/.test(g.title) ? "Winner" : g.name} <span style={{ color: T.faint }}>· {ms.length}</span></span><span style={{ color: T.chrome }}>{isOpen ? "▴" : "▾"}</span>
              </button>
              {isOpen && <div style={{ display: "grid", gap: 4, paddingBottom: 8 }}>
                {ms.map(m => <div key={m.ticker} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto auto", gap: 6, alignItems: "center" }}>
                  <span style={{ minWidth: 0, fontSize: 12, overflowWrap: "anywhere" }}>{m.sub}</span>{sideBtn(g, m, "yes")}{sideBtn(g, m, "no")}
                </div>)}
              </div>}
            </div>; })}
        </div>; })}
      <div style={{ fontSize: 10, color: T.faint, marginTop: 8 }}>Prices are Kalshi's asks right now (refreshed every 20 s). Tap YES or NO to put it on the slip; it's bought on Kalshi from there.</div>
    </div>}
  </div>;
}

// ─── THE LIVE TRACKER (Arena): the game as it happens. The summary is re-read every 10 seconds while it's live: score
// by period, the last play, a court / rink / field / diamond with what's going on, the play-by-play, win probability,
// leaders and team stats. Everything comes from the game's live feed; nothing is drawn that didn't happen.
function useLiveSummary(sport, row) {
  const [st, setSt] = useState({ id: null, feed: null, err: null, at: 0 });
  useEffect(() => {
    if (!row?.id || !row.slug || !ROUTES[sport]) return;
    let alive = true, timer = null;
    const pull = async () => {
      if (typeof document !== "undefined" && document.hidden) { timer = setTimeout(pull, 10000); return; }
      try { const j = await getJSON(summaryUrl(sport, row.slug, row.id)); const feed = liveFeed(j, sport); if (alive) setSt({ id: row.id, feed, err: null, at: Date.now() }); if (alive && feed && feed.state === "post") return; }
      catch (e) { if (alive) setSt(x => ({ ...x, id: row.id, err: "Couldn't reach the live feed. Retrying." })); }
      if (alive) timer = setTimeout(pull, 10000);
    };
    setSt({ id: row.id, feed: null, err: null, at: 0 });
    pull();
    return () => { alive = false; clearTimeout(timer); };
  }, [sport, row?.id, row?.slug]);
  return st.id === row?.id ? st : { feed: null, err: null, at: 0 };
}
const SIDE_C = { away: AWAY_DEF, home: HOME_DEF };
function CourtView({ shots, away, home }) {
  return <svg viewBox="-2 -2 98 54" role="img" aria-label={`Shot chart: ${shots.length} shots so far, ${away} at the left basket, ${home} at the right`} style={{ width: "100%", display: "block", background: "linear-gradient(90deg,rgba(143,0,255,.10),rgba(23,242,208,.05))" }}>
    <g fill="none" stroke="rgba(194,123,255,.55)" strokeWidth=".35">
      <rect x="0" y="0" width="94" height="50"/><line x1="47" y1="0" x2="47" y2="50"/><circle cx="47" cy="25" r="6"/>
      <rect x="0" y="17" width="19" height="16"/><rect x="75" y="17" width="19" height="16"/>
      <path d="M0 3 H14 A23.75 23.75 0 0 1 14 47 H0"/><path d="M94 3 H80 A23.75 23.75 0 0 0 80 47 H94"/>
      <circle cx="5.25" cy="25" r=".9"/><circle cx="88.75" cy="25" r=".9"/>
    </g>
    {shots.map((p, i) => p.made
      ? <circle key={i} cx={p.x} cy={p.y} r={p.last ? 1.4 : .9} fill={SIDE_C[p.side] || NEON.green} stroke={p.last ? "#fff" : "none"} strokeWidth=".4"><title>{p.text}</title></circle>
      : <circle key={i} cx={p.x} cy={p.y} r={p.last ? 1.4 : .8} fill="none" stroke={SIDE_C[p.side] || NEON.red} strokeWidth=".35" opacity=".8"><title>{p.text}</title></circle>)}
    {shots.filter(p => p.last).map((p, i) => <circle key={`r${i}`} cx={p.x} cy={p.y} r="3" fill="none" stroke="#fff" strokeWidth=".3" opacity=".7"/>)}
  </svg>;
}
function RinkView({ shots }) {
  return <svg viewBox="-2 -2 204 89" role="img" aria-label={`Shot map: ${shots.length} shots so far`} style={{ width: "100%", display: "block", background: "linear-gradient(90deg,rgba(47,155,255,.08),rgba(143,0,255,.08))" }}>
    <g fill="none" strokeWidth=".6"><rect x="0" y="0" width="200" height="85" rx="28" stroke="rgba(194,123,255,.6)"/><line x1="100" y1="0" x2="100" y2="85" stroke="#FF335588"/>
      <line x1="75" y1="0" x2="75" y2="85" stroke="#2F9BFF88"/><line x1="125" y1="0" x2="125" y2="85" stroke="#2F9BFF88"/><line x1="11" y1="4" x2="11" y2="81" stroke="#FF335566"/><line x1="189" y1="4" x2="189" y2="81" stroke="#FF335566"/>
      <circle cx="100" cy="42.5" r="15" stroke="rgba(194,123,255,.4)"/></g>
    {shots.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={p.made ? 2.6 : p.last ? 2.2 : 1.5} fill={p.made ? NEON.green : "none"} stroke={p.made ? "#fff" : SIDE_C[p.side] || T.dim} strokeWidth=".6"><title>{p.text}</title></circle>)}
  </svg>;
}
function FieldView({ s, away, home }) {
  const X = v => 10 + v;
  return <svg viewBox="0 0 120 54" role="img" aria-label={`Field: ${s.text || "ball position"}`} style={{ width: "100%", display: "block", background: "rgba(43,255,136,.05)" }}>
    <rect x="0" y="0" width="10" height="54" fill={`${AWAY_DEF}33`}/><rect x="110" y="0" width="10" height="54" fill={`${HOME_DEF}33`}/>
    <text x="5" y="27" fill={AWAY_DEF} fontSize="4" textAnchor="middle" transform="rotate(-90 5 27)" fontFamily="Orbitron, sans-serif">{away}</text>
    <text x="115" y="27" fill={HOME_DEF} fontSize="4" textAnchor="middle" transform="rotate(90 115 27)" fontFamily="Orbitron, sans-serif">{home}</text>
    {Array.from({ length: 11 }, (_, i) => <line key={i} x1={10 + i * 10} y1="0" x2={10 + i * 10} y2="54" stroke="rgba(194,123,255,.35)" strokeWidth=".3"/>)}
    {[10, 20, 30, 40, 50, 40, 30, 20, 10].map((n, i) => <text key={i} x={20 + i * 10} y="50" fill="rgba(241,230,255,.45)" fontSize="3" textAnchor="middle">{n}</text>)}
    {s.firstDown != null && <line x1={X(s.firstDown)} y1="0" x2={X(s.firstDown)} y2="54" stroke={NEON.gold} strokeWidth=".6"/>}
    {s.x != null && <><line x1={X(s.x)} y1="0" x2={X(s.x)} y2="54" stroke="#2F9BFF" strokeWidth=".6"/><ellipse cx={X(s.x)} cy="27" rx="2.2" ry="1.4" fill="#C8763A" stroke="#fff" strokeWidth=".3"/></>}
  </svg>;
}
function DiamondView({ s }) {
  const base = (on, x, y, k) => <rect key={k} x={x - 4} y={y - 4} width="8" height="8" transform={`rotate(45 ${x} ${y})`} fill={on ? NEON.gold : "none"} stroke={on ? NEON.gold : "rgba(194,123,255,.6)"} strokeWidth=".8"/>;
  const dots = (n, of, c) => Array.from({ length: of }, (_, i) => <circle key={i} cx={8 + i * 7} cy="0" r="2.4" fill={i < n ? c : "none"} stroke={c} strokeWidth=".6"/>);
  return <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 14, alignItems: "center" }}>
    <svg viewBox="0 0 100 70" role="img" aria-label={`Bases: ${["first", "second", "third"].filter((_, i) => s.on[i]).join(", ") || "empty"}; ${s.outs} out`} style={{ width: "100%", maxWidth: 260, display: "block" }}>
      <path d="M50 64 L80 34 L50 6 L20 34 Z" fill="rgba(43,255,136,.05)" stroke="rgba(194,123,255,.4)" strokeWidth=".6"/>
      {base(s.on[1], 50, 8, "2")}{base(s.on[0], 78, 34, "1")}{base(s.on[2], 22, 34, "3")}
      <path d="M46 62 h8 v3 l-4 3 l-4 -3 z" fill="#fff" opacity=".8"/>
    </svg>
    <div style={{ display: "grid", gap: 8, fontSize: 11 }}>
      {[["B", s.balls, 4, NEON.green], ["S", s.strikes, 3, NEON.gold], ["O", s.outs, 3, NEON.red]].map(([t, n, of, c]) => <div key={t} style={{ display: "flex", alignItems: "center", gap: 6 }}><b style={{ width: 12 }}>{t}</b><svg width={of * 7 + 6} height="8" viewBox={`3 -4 ${of * 7 + 2} 8`} aria-hidden="true">{dots(n, of, c)}</svg></div>)}
    </div>
  </div>;
}
function WinProbLine({ wp, away, home }) {
  if (!wp || wp.length < 3) return null;
  const W = 300, H = 60, pts = wp.map((v, i) => `${(i / (wp.length - 1)) * W},${H - v * H}`).join(" "), now = wp[wp.length - 1];
  const lead = now >= 0.5 ? { t: home, v: now, c: HOME_DEF } : { t: away, v: 1 - now, c: AWAY_DEF };
  return <div>
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: T.dim }}><span>WIN PROBABILITY · live</span><span><b style={{ color: lead.c }}>{lead.t} {Math.round(lead.v * 100)}%</b></span></div>
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Win probability over the game: ${lead.t} ${Math.round(lead.v * 100)}% now`} style={{ width: "100%", height: 60, display: "block", marginTop: 4 }}>
      <line x1="0" y1={H / 2} x2={W} y2={H / 2} stroke="rgba(167,80,255,.3)" strokeDasharray="4 4"/>
      <polyline points={pts} fill="none" stroke={T.chrome} strokeWidth="2" vectorEffect="non-scaling-stroke"/>
    </svg>
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9, color: T.faint }}><span>{home} ▲</span><span>{away} ▼</span></div>
  </div>;
}
function LiveTracker({ sport, row }) {
  const { feed: f, err, at } = useLiveSummary(sport, row);
  const [all, setAll] = useState(false);
  if (!row?.slug) return null;
  if (!f) return <Panel title="LIVE TRACKER"><div style={{ fontSize: 12, color: err ? "#FF8095" : T.dim }}>{err || "Connecting to the live feed…"}</div></Panel>;
  const A = f.F.away, H = f.F.home, nP = Math.max(A.lines.length, H.lines.length);
  const pLbl = i => (f.fam === "base" ? String(i + 1) : f.fam === "soccer" ? (i < 2 ? `${i + 1}H` : `ET${i - 1}`) : f.fam === "hockey" ? (i < 3 ? `P${i + 1}` : "OT") : i < (sport === "CBB" ? 2 : 4) ? (sport === "CBB" ? `${i + 1}H` : `Q${i + 1}`) : `OT${i - (sport === "CBB" ? 1 : 3) > 1 ? i - (sport === "CBB" ? 1 : 3) : ""}`);
  const cell = { padding: "5px 6px", textAlign: "center", fontFamily: F.d, fontSize: 11 };
  const plays = all ? f.plays.slice(0, 60) : f.plays.slice(0, 10);
  return <Panel title={f.state === "post" ? "FINAL · TRACKER" : "● LIVE TRACKER"} right={at ? `updated ${new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" })}` : null} color={f.state === "in" ? NEON.red : T.chrome}>
    {nP > 0 && <div style={{ overflowX: "auto" }}><table style={{ borderCollapse: "collapse", width: "100%", minWidth: 220 }}>
      <thead><tr><th style={{ ...cell, textAlign: "left", color: T.faint, fontSize: 9 }}/>{Array.from({ length: nP }, (_, i) => <th key={i} style={{ ...cell, color: T.faint, fontSize: 9 }}>{pLbl(i)}</th>)}<th style={{ ...cell, color: T.chrome, fontSize: 9 }}>T</th></tr></thead>
      <tbody>{[A, H].map((t, k) => <tr key={k} style={{ borderTop: `1px solid ${T.line}` }}><td style={{ ...cell, textAlign: "left", color: k ? HOME_DEF : AWAY_DEF }}>{t.abbr}</td>{Array.from({ length: nP }, (_, i) => <td key={i} style={{ ...cell, color: T.ink, fontFamily: F.m }}>{t.lines[i] ?? ""}</td>)}<td style={{ ...cell, color: "#fff", fontWeight: 900 }}>{t.score ?? ""}</td></tr>)}</tbody>
    </table></div>}
    {f.last && <div style={{ marginTop: 10, padding: "9px 11px", borderLeft: `3px solid ${f.last.scoring ? NEON.green : T.chrome}`, background: f.last.scoring ? "rgba(43,255,136,.08)" : "rgba(143,0,255,.10)", fontSize: 12, lineHeight: 1.5 }}>
      <span style={{ fontFamily: F.d, fontSize: 9, letterSpacing: 2, color: f.last.scoring ? NEON.green : T.chrome }}>LAST PLAY{f.last.clock ? ` · ${[f.last.period, f.last.clock].filter(Boolean).join(" ")}` : ""}</span>
      <div style={{ overflowWrap: "anywhere" }}>{f.last.text}</div>
    </div>}
    <div style={{ marginTop: 10, border: `1px solid ${T.line}` }}>
      {f.fam === "basket" && <CourtView shots={f.shots} away={A.abbr} home={H.abbr}/>}
      {f.fam === "hockey" && <RinkView shots={f.shots}/>}
      {f.fam === "foot" && f.situation && <FieldView s={f.situation} away={A.abbr} home={H.abbr}/>}
      {f.fam === "base" && f.situation && <div style={{ padding: 10 }}><DiamondView s={f.situation}/></div>}
      {f.fam === "soccer" && f.possession && <div style={{ padding: 10 }}><div style={{ display: "flex", justifyContent: "space-between", fontSize: 11 }}><span style={{ color: AWAY_DEF }}>{A.abbr} {f.possession.a}%</span><span style={{ color: T.faint }}>POSSESSION</span><span style={{ color: HOME_DEF }}>{f.possession.h}% {H.abbr}</span></div>
        <div style={{ display: "flex", height: 8, marginTop: 6 }}><div style={{ width: `${f.possession.a}%`, background: AWAY_DEF }}/><div style={{ flex: 1, background: HOME_DEF }}/></div></div>}
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8, padding: "6px 10px", fontSize: 10, color: T.dim, borderTop: `1px solid ${T.line}` }}>
        {f.fam === "basket" || f.fam === "hockey" ? <span>{f.shots.length} shots · filled = scored · <span style={{ color: AWAY_DEF }}>{A.abbr}</span> / <span style={{ color: HOME_DEF }}>{H.abbr}</span> · ringed = latest</span>
          : f.fam === "foot" && f.situation ? <span style={{ color: f.situation.redZone ? NEON.red : T.dim }}>{f.situation.text || "Between plays"}{f.situation.poss ? ` · ${f.situation.poss === "away" ? A.abbr : H.abbr} ball` : ""}{f.situation.redZone ? " · RED ZONE" : ""}</span>
          : f.fam === "base" && f.situation ? <span>{f.situation.inning}{f.situation.batter ? ` · AB: ${f.situation.batter}` : ""}{f.situation.pitcher ? ` · P: ${f.situation.pitcher}` : ""}</span>
          : <span>{f.detail}</span>}
        <span>{f.detail}</span>
      </div>
    </div>
    {f.wp.length > 2 && <div style={{ marginTop: 12 }}><WinProbLine wp={f.wp} away={A.abbr} home={H.abbr}/></div>}
    <div style={{ marginTop: 12 }}>
      <div style={{ fontFamily: F.d, fontSize: 9, letterSpacing: 2, color: T.faint, marginBottom: 4 }}>PLAY BY PLAY</div>
      {plays.length ? plays.map(p => <div key={p.id} style={{ display: "grid", gridTemplateColumns: "64px minmax(0,1fr) auto", gap: 8, padding: "6px 0", borderTop: `1px solid ${T.line}`, fontSize: 11, lineHeight: 1.45 }}>
        <span style={{ color: T.faint, overflowWrap: "anywhere" }}>{[p.period, p.clock].filter(Boolean).join(" ")}</span>
        <span style={{ color: p.scoring ? "#fff" : T.ink, fontWeight: p.scoring ? 700 : 400, overflowWrap: "anywhere" }}>{p.side && <span style={{ color: SIDE_C[p.side] }}>● </span>}{p.text}</span>
        <span style={{ fontFamily: F.d, color: p.scoring ? NEON.green : T.faint, whiteSpace: "nowrap" }}>{p.as != null && p.hs != null ? `${p.as}-${p.hs}` : ""}</span>
      </div>) : <div style={{ fontSize: 11, color: T.dim }}>No plays logged yet.</div>}
      {f.plays.length > 10 && <button onClick={() => setAll(!all)} style={{ ...btnStyle(false), width: "100%", marginTop: 6, color: T.dim, cursor: "pointer" }}>{all ? "SHOW LESS" : `SHOW MORE (${Math.min(60, f.plays.length)})`}</button>}
    </div>
    {(f.F.leaders.away.length > 0 || f.F.teamStats.length > 0) && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 12, marginTop: 12 }}>
      {f.F.leaders.away.length + f.F.leaders.home.length > 0 && <div>
        <div style={{ fontFamily: F.d, fontSize: 9, letterSpacing: 2, color: T.faint, marginBottom: 4 }}>LEADERS</div>
        {[["away", A], ["home", H]].flatMap(([k, t]) => f.F.leaders[k].slice(0, 3).map((l, i) => <div key={`${k}${i}`} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8, padding: "4px 0", borderTop: `1px solid ${T.line}`, fontSize: 11 }}>
          <span style={{ overflowWrap: "anywhere" }}><span style={{ color: SIDE_C[k] }}>{t.abbr}</span> {l.name} <span style={{ color: T.faint }}>· {l.cat}</span></span><b>{l.v}</b></div>))}
      </div>}
      {f.F.teamStats.length > 0 && <div>
        <div style={{ fontFamily: F.d, fontSize: 9, letterSpacing: 2, color: T.faint, marginBottom: 4 }}>TEAM STATS · <span style={{ color: AWAY_DEF }}>{A.abbr}</span> / <span style={{ color: HOME_DEF }}>{H.abbr}</span></div>
        {f.F.teamStats.slice(0, 8).map(r => <div key={r.key} style={{ display: "grid", gridTemplateColumns: "56px minmax(0,1fr) 56px", gap: 6, padding: "4px 0", borderTop: `1px solid ${T.line}`, fontSize: 11 }}>
          <b style={{ color: AWAY_DEF }}>{r.a}</b><span style={{ textAlign: "center", color: T.dim, overflowWrap: "anywhere" }}>{r.label}</span><b style={{ color: HOME_DEF, textAlign: "right" }}>{r.h}</b></div>)}
      </div>}
    </div>}
  </Panel>;
}

// A · TERMINAL: sports and shortcuts on the left, the board in the middle (every price tappable, sim vs Kalshi), the slip on the right
function TerminalView({ sport, league, onPickSport, onPick, onBox, onSlate, onBest, onBetsTab, onTools, onToolsKalshi, slateOff, field, fieldBoard, extras = {} }) {
  const { kal } = useKal(), board = useBoardRows(sport, league), sl = useHomeSlate(sport, league, !field);
  const cart = useCart(), inCart = new Set(cart.map(x => x.key));
  const liveCtx = useLiveContext(board.rows, sport, kal);
  const games = useMemo(() => boardGames(board.rows, sl.ranked, sport, liveCtx), [board.rows, sl.ranked, sport, liveCtx]);
  const prices = useBoardPrices(games, kal);
  const lbl = (league && itemLabel(sport, league)) || SPORT_CFG[sport].label;
  return <>
    <Ticker rows={board.rows} onBox={onBox} onPick={onPick}/>
    <div className="bb-book">
      <aside className="bb-book-rail">
        <PickerFold slim sport={sport} league={league} onPick={onPickSport}/>
        {railBtn("▤ SLATE", "every game, best to worst", onSlate, T.chrome, slateOff)}
        {railBtn("★ BEST BET", "the one pick", onBest, NEON.teal, slateOff)}
        {railBtn("🎟 MY BETS", "tickets · cash out", () => onBetsTab("mine"), NEON.purple)}
        {railBtn("👥 LIVE TICKETS", "everyone's, TAIL", () => onBetsTab("live"), NEON.purple)}
        {railBtn("🧰 TOOLS", "The Book · Kalshi", onTools, NEON.gold)}
        {extras.slateNote}
      </aside>
      <main className="bb-book-main">
        {field ? fieldBoard : <Panel title={`${lbl.toUpperCase()} · LINES`} right={sl.loading ? "scanning the slate…" : kal ? "teal = Kalshi's price" : "Kalshi prices shown where listed"}>
          <div style={{ fontSize: 10, color: T.faint, marginBottom: 6, lineHeight: 1.5 }}>Tap a price to put it on the slip. Green = our sim beats Kalshi's price by 3+ points.</div>
          {!board.rows && <div style={{ fontSize: 12, color: T.dim }}>Loading the board…</div>}
          {board.err && <div style={{ fontSize: 12, color: "#FF8095" }}>{board.err}</div>}
          {board.rows && !games.length && <div style={{ fontSize: 12, color: T.dim }}>No {lbl} games left today{sl.loading ? "; checking tomorrow's slate…" : "."}</div>}
          <OddsBoard games={games} prices={prices} inCart={inCart} onPick={onPick} onBox={onBox} kal={kal}/>
          {sl.err && <div style={{ fontSize: 11, color: T.faint, marginTop: 8 }}>Slate scan: {sl.err} Lines show without the sim.</div>}
        </Panel>}
        {extras.matchup}{extras.games}
      </main>
      <aside className="bb-book-slip"><PageSlip kal={kal} onTools={onToolsKalshi} onPlaced={() => onBetsTab("mine")}/></aside>
    </div>
  </>;
}

// B · FEED: the best pick up top, the biggest edges, game cards, and what your friends are riding
function FriendsTickets({ onBetsTab, limit = 5, gameId = null, kal = null }) {
  const [d, setD] = useState(null);
  useEffect(() => { let on = true, t = null; const pull = () => api("GET", "tickets/live").then(j => on && setD(j)).catch(() => on && setD(x => x || { tickets: [] })).finally(() => { if (on) t = setTimeout(pull, 60000); }); pull(); return () => { on = false; clearTimeout(t); }; }, []);
  const list = (d?.tickets || []).filter(t => !gameId || t.legs.some(l => String(l.eventId) === String(gameId))).slice(0, limit);
  const { gameOf, isLiveNow, track } = useLegTrack(list, !!gameId && list.length > 0);
  if (!d) return <div style={{ fontSize: 12, color: T.dim }}>Loading tickets…</div>;
  if (!list.length) return <div style={{ fontSize: 12, color: T.dim }}>{gameId ? "No tickets on this game yet." : "No tickets riding right now."}</div>;
  return <div style={{ display: "grid", gap: 8 }}>{list.map(t => <SlipCard key={t.id} sl={t} track={gameId && isLiveNow(t) ? track : null} gameOfLeg={gameId ? gameOf : null}
    top={<div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8, alignItems: "center", marginBottom: 6 }}><b style={{ overflowWrap: "anywhere" }}>{t.username}{t.you ? <span style={{ color: T.chrome, fontWeight: 400 }}> · you</span> : ""}</b>{!t.you && <button onClick={() => onBetsTab("live")} style={{ padding: "5px 9px", border: `1px solid ${NEON.gold}`, background: "none", color: NEON.gold, fontFamily: F.d, fontSize: 9, letterSpacing: 1.5, cursor: "pointer" }}>TAIL ▸</button>}</div>}
    foot={t.kalshi ? (t.you ? <CashOut sl={t} kal={kal} onCashed={() => {}}/> : <CashValue sl={t}/>) : null}/>)}</div>;
}
function TopThree() {
  const [d, setD] = useState(null);
  useEffect(() => { api("GET", "board").then(setD).catch(() => setD({ money: [] })); }, []);
  if (!d) return <div style={{ fontSize: 12, color: T.dim }}>Loading…</div>;
  if (!d.money?.length) return <div style={{ fontSize: 12, color: T.dim }}>No graded bets yet.</div>;
  return <div>{d.money.slice(0, 3).map((p, i) => <div key={p.username} style={{ display: "grid", gridTemplateColumns: "22px minmax(0,1fr) auto", gap: 8, padding: "7px 0", borderBottom: `1px solid ${T.line}` }}>
    <span style={{ fontFamily: F.d, color: i === 0 ? NEON.gold : T.dim }}>{i + 1}</span><span style={{ overflowWrap: "anywhere" }}>{p.username}</span><span style={{ color: p.net >= 0 ? NEON.green : NEON.red }}>{sCash(p.net)}</span></div>)}</div>;
}
const legOfBet = (g, b) => (b ? { leg: legFromRow(g.R, { market: MK_OF[b.market], side: b.side, line: b.line }), label: b.label } : null);
function FeedView({ sport, league, onPickSport, onPick, onBox, onBetsTab, field, fieldBoard, extras = {} }) {
  const { kal } = useKal(), board = useBoardRows(sport, league), sl = useHomeSlate(sport, league, !field);
  const cart = useCart(), inCart = new Set(cart.map(x => x.key));
  const liveCtx = useLiveContext(board.rows, sport, kal);
  const games = useMemo(() => boardGames(board.rows, sl.ranked, sport, liveCtx), [board.rows, sl.ranked, sport, liveCtx]);
  const picks = games.filter(g => g.pick).sort((a, b) => ({ A: 0, B: 1, C: 2 }[a.grade] ?? 3) - ({ A: 0, B: 1, C: 2 }[b.grade] ?? 3) || b.pick.score - a.pick.score);
  const [hi, setHi] = useState(0), hero = picks[Math.min(hi, Math.max(0, picks.length - 1))] || null, heroLeg = hero && legOfBet(hero, hero.pick);
  const lbl = (league && itemLabel(sport, league)) || SPORT_CFG[sport].label;
  const quick = [["NBA", null, "NBA"], ["NFL", null, "NFL"], ["CBB", null, "CBB"], ["NHL", null, "NHL"], ["Soccer", "eng.1", "EPL"], ["Soccer", "uefa.champions", "UCL"], ["MMA", "ufc", "UFC"], ["Tennis", "atp", "ATP"], ["WNBA", null, "WNBA"], ["CFB", null, "CFB"]];
  const add = x => x && <button onClick={() => cartToggle(x.leg)} aria-pressed={inCart.has(pickKey(x.leg))} style={{ padding: "11px 16px", border: `1px solid ${NEON.teal}`, background: inCart.has(pickKey(x.leg)) ? "rgba(23,242,208,.3)" : "rgba(23,242,208,.16)", color: "#fff", fontFamily: F.d, fontSize: 10, letterSpacing: 2, cursor: "pointer" }}>{inCart.has(pickKey(x.leg)) ? "✓ ON YOUR SLIP" : "ADD TO SLIP"}</button>;
  return <>
    <div style={{ display: "flex", gap: 12, overflowX: "auto", padding: "12px 0 6px" }}>
      {quick.map(([sp, lg, t]) => { const on = sport === sp && (league || null) === lg; return <button key={t} onClick={() => onPickSport(sp, lg)} aria-pressed={on} style={{ flex: "0 0 auto", display: "grid", justifyItems: "center", gap: 5, border: "none", background: "none", color: on ? "#fff" : T.dim, fontFamily: F.m, fontSize: 10, cursor: "pointer" }}>
        <span style={{ display: "grid", placeItems: "center", width: 50, height: 50, borderRadius: 25, border: `2px solid ${on ? T.chrome : T.line}`, background: T.panel, fontFamily: F.d, fontSize: 10, color: "#fff", boxShadow: on ? "0 0 14px rgba(143,0,255,.5)" : "none" }}>{t}</span>{t}</button>; })}
    </div>
    <PickerFold sport={sport} league={league} onPick={onPickSport}/>
    {extras.tiles}{extras.slateNote}
    <div className="bb-book">
      <main className="bb-book-main" style={{ flexBasis: 640 }}>
        {field ? fieldBoard : <>
        <section style={{ marginTop: 14, border: `1px solid ${T.chrome}`, background: "linear-gradient(120deg,rgba(143,0,255,.35),rgba(14,4,26,.85) 60%)", padding: 18, boxShadow: "0 0 30px rgba(143,0,255,.28)" }}>
          {!hero ? <div style={{ fontSize: 12, color: T.dim }}>{sl.loading ? `Scanning every ${lbl} game for the best bet…` : sl.err ? `Slate scan: ${sl.err}` : `No graded ${lbl} bet on the board right now.`}</div> : <>
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 14 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontFamily: F.d, fontSize: 10, letterSpacing: 3, color: NEON.teal }}>{hi === 0 ? "BEST OF SLATE" : `PICK ${hi + 1} OF ${picks.length}`} · {lbl.toUpperCase()}</div>
                <div style={{ fontFamily: F.d, fontWeight: 900, fontSize: "clamp(20px,4vw,32px)", marginTop: 8, color: "#fff", overflowWrap: "anywhere" }}>{hero.pick.label.replace(/\s*\([^)]*\)\s*$/, "")}</div>
                <div style={{ color: T.dim, marginTop: 4, fontSize: 12 }}>{hero.R.away.abbr || hero.R.away.name} @ {hero.R.home.abbr || hero.R.home.name} · {statusTxt(hero)} · 10,000 sims</div>
              </div>
              <span style={{ display: "grid", placeItems: "center", width: 58, height: 58, border: `2px solid ${GRADE_C(hero.grade)}`, color: GRADE_C(hero.grade), fontFamily: F.d, fontWeight: 900, fontSize: 26 }}>{hero.grade}</span>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12, fontSize: 12 }}>
              <span style={{ padding: "5px 9px", border: `1px solid ${NEON.green}`, color: NEON.green }}>GAP {signed((hero.pick.mev ?? 0) * 100)}%</span>
              <span style={{ padding: "5px 9px", border: `1px solid ${T.line}` }}>posted {fmtOdds(hero.pick.odds)}</span>
              <span style={{ padding: "5px 9px", border: `1px solid ${T.line}` }}>fair {Math.round((hero.pick.fair ?? 0) * 100)}% · {hero.pick.fairN} books</span>
              {hero.pick.need7 != null && <span style={{ padding: "5px 9px", border: `1px solid ${T.line}` }}>good to {fmtOdds(hero.pick.need7)}</span>}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14, alignItems: "center" }}>
              {add(heroLeg)}
              <button onClick={() => onPick(hero.row || { away: { name: hero.R.away.name }, home: { name: hero.R.home.name } })} style={{ padding: "11px 16px", border: `1px solid ${T.line}`, background: "none", color: T.ink, fontFamily: F.d, fontSize: 10, letterSpacing: 2, cursor: "pointer" }}>FULL SIM ▸</button>
              {picks.length > 1 && <span style={{ display: "flex", gap: 6, marginLeft: "auto" }}>{picks.slice(0, 5).map((_, i) => <button key={i} aria-label={`pick ${i + 1}`} onClick={() => setHi(i)} style={{ width: 24, height: 24, padding: 0, border: "none", background: "none", cursor: "pointer", display: "grid", placeItems: "center" }}><span style={{ width: 20, height: 3, background: i === hi ? "#fff" : "rgba(241,230,255,.25)" }}/></button>)}</span>}
            </div>
          </>}
        </section>
        {picks.length > 1 && <Panel title="BOARDROOM EDGES" right="where the sim beats the price most">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(170px,1fr))", gap: 8 }}>
            {picks.slice(1, 7).map(g => { const x = legOfBet(g, g.pick), on = inCart.has(pickKey(x.leg)); return <div key={g.id} style={{ border: `1px solid ${T.line}`, padding: 10, display: "grid", gap: 5 }}>
              <span style={{ fontSize: 10, color: T.faint }}>{statusTxt(g)} · grade <b style={{ color: GRADE_C(g.grade) }}>{g.grade}</b></span>
              <b style={{ fontFamily: F.d, fontSize: 12, overflowWrap: "anywhere" }}>{g.pick.label.replace(/\s*\([^)]*\)\s*$/, "")}</b>
              <span style={{ fontSize: 11, color: NEON.green }}>gap {signed((g.pick.mev ?? 0) * 100)}% · {g.pick.fairN} books</span>
              <button onClick={() => cartToggle(x.leg)} aria-pressed={on} style={{ padding: 8, border: `1px solid ${on ? NEON.teal : T.chrome}`, background: on ? "rgba(23,242,208,.16)" : "rgba(143,0,255,.2)", color: "#fff", fontFamily: F.m, cursor: "pointer" }}>{on ? "✓ on slip" : `add · ${fmtOdds(g.pick.odds)}`}</button>
            </div>; })}
          </div>
        </Panel>}
        <Panel title={`${lbl.toUpperCase()} · TODAY`} right={board.rows ? `${games.length} games` : "loading…"}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(270px,1fr))", gap: 8 }}>
            {games.map(g => <div key={g.id} style={{ border: `1px solid ${g.state === "in" ? NEON.red + "88" : T.line}`, padding: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 10, marginBottom: 8 }}><span style={{ color: g.state === "in" ? NEON.red : T.chrome, fontFamily: F.d }}>{statusTxt(g)}</span>{g.grade && <span style={{ color: GRADE_C(g.grade) }}>grade {g.grade}</span>}</div>
              {[["a", g.R.away], ["h", g.R.home]].map(([k, t]) => <div key={k} style={{ display: "grid", gridTemplateColumns: "minmax(44px,1fr) repeat(3,minmax(60px,1fr))", gap: 5, alignItems: "center", marginBottom: 5 }}>
                <b style={{ fontFamily: F.d, fontSize: 12, overflowWrap: "anywhere" }}>{t.abbr || t.name}{g.row && g.state === "in" ? <span style={{ fontFamily: F.m, color: "#fff" }}> {g.row[k === "a" ? "away" : "home"].score}</span> : null}</b>
                {g.cols.map(c => <PriceBtn key={c.t} s={c[k]} k={null} inCart={inCart} compact/>)}
              </div>)}
              <GameMarkets leg={g.cols[2].a?.leg} kal={kal} inCart={inCart}/>
            </div>)}
          </div>
          {board.rows && !games.length && <div style={{ fontSize: 12, color: T.dim }}>No {lbl} games left today.</div>}
        </Panel></>}
        {extras.matchup}{extras.games}
      </main>
      <aside className="bb-book-slip">
        <Panel title="FRIENDS' TICKETS" right="riding now"><FriendsTickets onBetsTab={onBetsTab} kal={kal}/></Panel>
        <Panel title="THIS WEEK · TOP 3" right="by money"><TopThree/></Panel>
      </aside>
    </div>
  </>;
}

// C · ARENA: live first. Games in play on the left; the one you pick in the middle (score, Kalshi's live prices, every
// ticket riding it with live stat bars and cash out); the slip on the right
function ArenaView({ sport, league, onPickSport, onPick, onBox, onSlate, onBest, onTools, onBetsTab, onToolsKalshi, slateOff, field, fieldBoard, extras = {} }) {
  const { kal } = useKal(), board = useBoardRows(sport, league), sl = useHomeSlate(sport, league, !field);
  const cart = useCart(), inCart = new Set(cart.map(x => x.key));
  const liveCtx = useLiveContext(board.rows, sport, kal);
  const games = useMemo(() => boardGames(board.rows, sl.ranked, sport, liveCtx), [board.rows, sl.ranked, sport, liveCtx]);
  const live = games.filter(g => g.state === "in"), next = games.filter(g => g.state === "pre");
  const [pick, setPick] = useState(null), g = games.find(x => x.id === pick) || live[0] || next[0] || null;
  const prices = useBoardPrices(g ? [g] : [], kal);
  const lbl = (league && itemLabel(sport, league)) || SPORT_CFG[sport].label;
  const item = x => { const on = g && x.id === g.id, isL = x.state === "in";
    return <button key={x.id} onClick={() => setPick(x.id)} aria-pressed={on} style={{ display: "grid", gap: 4, width: "100%", padding: "9px 10px", border: "none", borderBottom: `1px solid ${T.line}`, borderLeft: `2px solid ${on ? (isL ? NEON.red : T.chrome) : "transparent"}`, background: on ? "rgba(143,0,255,.14)" : "none", color: T.ink, fontFamily: F.m, fontSize: 12, textAlign: "left", cursor: "pointer" }}>
      <span style={{ color: isL ? NEON.red : T.chrome, fontFamily: F.d, fontSize: 9, letterSpacing: 1 }}>{statusTxt(x)}</span>
      {[["away", x.R.away], ["home", x.R.home]].map(([k, t]) => <span key={k} style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span style={{ overflowWrap: "anywhere", minWidth: 0 }}>{t.abbr || t.name}</span><b>{x.row && isL ? x.row[k].score : ""}</b></span>)}
    </button>; };
  return <div className="bb-book">
    <aside className="bb-book-rail">
      <PickerFold slim sport={sport} league={league} onPick={onPickSport}/>
      <div style={{ marginTop: 10, border: `1px solid ${T.line}`, background: T.panel }}>
        <div style={{ padding: "8px 10px", fontFamily: F.d, fontSize: 9, letterSpacing: 2, color: live.length ? NEON.red : T.faint, borderBottom: `1px solid ${T.line}` }}>{live.length ? `● IN PLAY · ${live.length}` : "NOTHING LIVE"}</div>
        {live.map(item)}
        {next.length > 0 && <div style={{ padding: "8px 10px", fontFamily: F.d, fontSize: 9, letterSpacing: 2, color: T.faint, borderBottom: `1px solid ${T.line}` }}>UP NEXT</div>}
        {next.slice(0, 8).map(item)}
        {!board.rows && <div style={{ padding: 10, fontSize: 12, color: T.dim }}>Loading…</div>}
      </div>
      {railBtn("▤ SLATE", "every game, best to worst", onSlate, T.chrome, slateOff)}
      {railBtn("★ BEST BET", "the one pick", onBest, NEON.teal, slateOff)}
      {railBtn("🎟 MY BETS", "tickets · cash out", () => onBetsTab("mine"), NEON.purple)}
      {railBtn("👥 LIVE TICKETS", "everyone's, TAIL", () => onBetsTab("live"), NEON.purple)}
      {railBtn("🧰 TOOLS", "The Book · Kalshi", onTools, NEON.gold)}
      {extras.slateNote}
    </aside>
    <main className="bb-book-main">
      {field ? fieldBoard : !g ? <Panel title={lbl.toUpperCase()}><div style={{ fontSize: 12, color: T.dim }}>{board.rows ? `No ${lbl} games left today.` : "Loading the board…"}</div></Panel> : <>
        <section style={{ marginTop: 14, border: `1px solid ${g.state === "in" ? NEON.red + "88" : T.line}`, background: "rgba(14,4,26,.85)", padding: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto minmax(0,1fr)", alignItems: "center", gap: 10 }}>
            {[["away", g.R.away], null, ["home", g.R.home]].map((x, i) => x ? <div key={i} style={{ textAlign: i ? "right" : "left", minWidth: 0 }}>
              <div style={{ fontFamily: F.d, fontSize: 12, color: T.dim, overflowWrap: "anywhere" }}>{(x[1].name || "").toUpperCase()}</div>
              <div style={{ fontFamily: F.d, fontWeight: 900, fontSize: "clamp(30px,6vw,46px)", color: "#fff" }}>{g.row && g.state === "in" ? g.row[x[0]].score : x[1].abbr}</div>
            </div> : <div key={i} style={{ textAlign: "center", color: g.state === "in" ? NEON.red : T.chrome, fontFamily: F.d, fontSize: 11, letterSpacing: 1 }}>{statusTxt(g)}</div>)}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
            {g.state === "in" && g.row && <button onClick={() => onBox(g.row)} style={{ flex: "1 1 160px", padding: 11, border: `1px solid ${NEON.red}`, background: "rgba(255,51,85,.12)", color: "#fff", fontFamily: F.d, fontSize: 10, letterSpacing: 2, cursor: "pointer" }}>LIVE BOX + WIN PROB ▸</button>}
            <button onClick={() => onPick(g.row || { away: { name: g.R.away.name }, home: { name: g.R.home.name } })} style={{ flex: "1 1 160px", padding: 11, border: `1px solid ${T.chrome}`, background: "rgba(143,0,255,.18)", color: "#fff", fontFamily: F.d, fontSize: 10, letterSpacing: 2, cursor: "pointer" }}>FULL SIMULATION ▸</button>
          </div>
        </section>
        {g.state === "in" && g.row && <LiveTracker key={g.id} sport={sport} row={g.row}/>}
        <Panel title={g.state === "in" ? "LIVE LINES · KALSHI" : "LINES"} right={g.grade ? `grade ${g.grade}` : null}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(180px,1fr))", gap: 10 }}>
            {g.cols.map((c, ci) => (c.a || c.h) ? <div key={c.t} style={{ border: `1px solid ${T.line}`, padding: 10 }}>
              <div style={{ fontFamily: F.d, fontSize: 9, letterSpacing: 2, color: T.faint, marginBottom: 8 }}>{c.t}</div>
              <div style={{ display: "grid", gap: 6 }}><PriceBtn s={c.a} k={prices[0]?.[ci]?.a} inCart={inCart}/><PriceBtn s={c.h} k={prices[0]?.[ci]?.h} inCart={inCart}/></div>
              {(() => { const e = edgeLine(c, prices[0]?.[ci]?.a, prices[0]?.[ci]?.h); return e ? <div style={{ fontSize: 10, color: e.c, marginTop: 6 }}>{e.t}</div> : null; })()}
            </div> : null)}
          </div>
        </Panel>
        <Panel title="EVERY KALSHI MARKET ON THIS GAME" right="YES or NO, any line"><GameMarkets key={g.id} leg={g.cols[2].a?.leg} kal={kal} inCart={inCart} startOpen/></Panel>
        <Panel title="TICKETS RIDING THIS GAME" right="yours: cash out · theirs: TAIL"><FriendsTickets onBetsTab={onBetsTab} gameId={g.id} limit={8} kal={kal}/></Panel>
      </>}
      {extras.matchup}{extras.games}
    </main>
    <aside className="bb-book-slip"><PageSlip kal={kal} onTools={onToolsKalshi} onPlaced={() => onBetsTab("mine")}/></aside>
  </div>;
}

// ─── HOME: four layouts to compare (VIEW switch at the top; remembered on this device) ────────────────────────────
//   classic  the original: picker, Bet Slips, Tools, slate, matchup, games, one under the other
//   split    a command center: games on the left; slate, slips, tools and the matchup in a column on the right
//   tabs     a compact header and tabs: GAMES / SLATE / SIM, with SLIPS and TOOLS one tap away
//   compact  a sportsbook board: four action tiles, the sport folded to one line, games as a dense list
const LAYOUTS = [["classic", "CLASSIC"], ["split", "SPLIT"], ["tabs", "TABS"], ["compact", "COMPACT"], ["terminal", "TERMINAL"], ["feed", "FEED"], ["arena", "ARENA"]];
// the sportsbook views carry the slip on the page (wide screens): the corner slip stays out of their way there
const PAGE_SLIP = new Set(["terminal", "arena"]);
const LAYOUT_LS = "bb.layout";
const layoutPref = () => { try { const v = localStorage.getItem(LAYOUT_LS); return LAYOUTS.some(([k]) => k === v) ? v : "classic"; } catch (_) { return "classic"; } };
function LayoutSwitch({ layout, setLayout }) {
  return <div style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", gap: 10, alignItems: "center", marginTop: 10 }}>
    <span style={{ fontFamily: F.d, fontSize: 9, letterSpacing: 2, color: T.faint }}>VIEW</span>
    <div role="group" aria-label="home layout" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(84px,1fr))", border: `1px solid ${T.line}` }}>
      {LAYOUTS.map(([k, t]) => <button key={k} onClick={() => setLayout(k)} aria-pressed={layout === k} style={{ minWidth: 0, padding: "6px 2px", border: "none", background: layout === k ? "rgba(143,0,255,0.3)" : "none", color: layout === k ? "#fff" : T.dim, fontFamily: F.d, fontSize: 9, letterSpacing: 1, cursor: "pointer", overflowWrap: "anywhere" }}>{t}</button>)}
    </div>
  </div>;
}
// the sport on one line; tap to open the full picker (it folds again once a league is picked)
function PickerFold({ sport, league, onPick, slim = false }) {
  const [open, setOpen] = useState(false), here = placeOf(sport, league), cat = MENU.find(m => m.key === here?.key);
  const lbl = (league && itemLabel(sport, league)) || itemLabel(sport, null) || SPORT_CFG[sport].label;
  return <div style={{ marginTop: 12 }}>
    <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label="change sport" style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr) auto", gap: 10, alignItems: "center", width: "100%", padding: "11px 12px", border: `1px solid ${T.chrome}`, background: "linear-gradient(90deg,rgba(143,0,255,.22),rgba(14,4,26,.7))", color: "#fff", cursor: "pointer", textAlign: "left" }}>
      <span style={{ fontSize: 16 }}><Ico>{cat?.icon || SPORT_CFG[sport].icon}</Ico></span>
      <span style={{ minWidth: 0, overflowWrap: "break-word", lineHeight: 1.3 }}><span style={{ fontFamily: F.d, fontSize: slim ? 11 : 12, letterSpacing: slim ? 1 : 2, display: slim ? "block" : "inline" }}>{(cat?.label || SPORT_CFG[sport].label).toUpperCase()}</span><span style={{ fontSize: 12, color: T.dim }}>{slim ? "" : " · "}{lbl}{here?.women ? " (W)" : ""}</span></span>
      <span style={{ fontFamily: F.d, fontSize: 10, letterSpacing: 1.5, color: T.chrome, whiteSpace: "nowrap" }}>{slim ? (open ? "▴" : "▾") : open ? "DONE ▴" : "CHANGE ▾"}</span>
    </button>
    {open && (slim
      ? <div style={{ position: "relative", zIndex: 30 }}><div style={{ position: "absolute", left: 0, top: 8, width: "min(880px, calc(100vw - 32px))", padding: 10, border: `1px solid ${T.chrome}`, background: "rgba(10,3,20,.98)", boxShadow: "0 12px 40px rgba(0,0,0,.6)" }}><SportPicker sport={sport} league={league} onPick={onPick} onChose={() => setOpen(false)}/></div></div>
      : <div style={{ marginTop: 8 }}><SportPicker sport={sport} league={league} onPick={onPick} onChose={() => setOpen(false)}/></div>)}
  </div>;
}
// SLATE · BEST · SLIPS · TOOLS as four tiles
function ActionTiles({ onSlate, onBest, onBets, onTools, slateOff, cols = 4 }) {
  const tile = (icon, t, sub, fn, c = T.chrome, off = false) => <button key={t} onClick={() => fn && fn()} disabled={off} style={{ display: "grid", gap: 4, justifyItems: "start", minWidth: 0, padding: "12px 10px", border: `1px solid ${c}`, background: `linear-gradient(160deg,${c}30,rgba(14,4,26,.75))`, color: "#fff", cursor: off ? "not-allowed" : "pointer", opacity: off ? 0.5 : 1, textAlign: "left", boxShadow: `0 0 14px ${c}33` }}>
    <span style={{ fontSize: 16 }}>{icon}</span><span style={{ fontFamily: F.d, fontSize: 11, letterSpacing: 2, overflowWrap: "anywhere" }}>{t}</span><span style={{ fontSize: 10, color: T.dim, lineHeight: 1.3, overflowWrap: "anywhere" }}>{sub}</span>
  </button>;
  return <div className={cols === 4 ? "bb-tiles4" : "bb-tiles2"} style={{ display: "grid", gap: 8, marginTop: 12 }}>
    {tile("▤", "SLATE", "every game, best to worst", onSlate, T.chrome, slateOff)}
    {tile("★", "BEST BET", "the one pick", onBest, NEON.teal, slateOff)}
    {tile("🎟", "SLIPS", "bet · track · tickets", onBets, NEON.purple)}
    {tile("🧰", "TOOLS", "The Book · Kalshi", onTools, NEON.gold)}
  </div>;
}
function SetupScreen({sport,league=null,onPickSport,layout="classic",setLayout,onBetsTab,onToolsKalshi,awayInput,setAwayInput,homeInput,setHomeInput,isNeutral,setIsNeutral,onFetch,loading,error,onSlate,onBest,onBets,onTools,onFinal,onBox,slateInfo,slateBusy,slateErr,onPick}){
  const canGo=awayInput.trim().length>1&&homeInput.trim().length>1,ok=canGo&&!loading;
  const slateOff=slateBusy||loading;
  const inp=c=>({width:"100%",background:"rgba(9,2,17,.8)",border:`1px solid ${c}66`,color:c,fontFamily:F.d,fontSize:14,fontWeight:700,padding:"12px",outline:"none",boxSizing:"border-box",boxShadow:`inset 0 0 14px ${c}18`});
  const indiv=isIndiv(sport), lbl=(league&&itemLabel(sport,league))||SPORT_CFG[sport].label, field=isField(sport);
  const ph=sport==="Tennis"?["Jannik Sinner","Carlos Alcaraz"]:sport==="MMA"?["Fighter one","Fighter two"]:["Dallas Cowboys","San Francisco 49ers"];
  const [tab,setTab0]=useState(()=>ssGet("bb.homeTab","games")), setTab=t=>{setTab0(t);ssSet("bb.homeTab",t);};
  const [simOpen,setSimOpen]=useState(false);
  const hero=small=>small
    ?<div role="heading" aria-level={1} aria-label="Bobby's Boardroom" style={{display:"flex",alignItems:"baseline",justifyContent:"center",gap:10,flexWrap:"wrap",padding:"16px 0 4px"}}>
        <span style={{fontFamily:F.d,fontWeight:700,fontSize:12,letterSpacing:6,color:T.chrome}}>BOBBY'S</span>
        <span style={{fontFamily:F.d,fontWeight:900,fontSize:"clamp(24px,6vw,34px)",letterSpacing:4,color:"#fff",lineHeight:1.05,textShadow:`0 0 14px ${T.brand}`}}>BOARDROOM</span>
      </div>
    :<div style={{textAlign:"center",padding:"34px 0 22px"}}>
      <div role="heading" aria-level={1} aria-label="Bobby's Boardroom">
        <div style={{fontFamily:F.d,fontWeight:700,fontSize:"clamp(14px,3.6vw,20px)",letterSpacing:10,color:T.chrome,marginBottom:4}}>BOBBY'S</div>
        <div style={{fontFamily:F.d,fontWeight:900,fontSize:"clamp(34px,9vw,58px)",letterSpacing:5,color:"#fff",lineHeight:1.05,textShadow:`0 0 18px ${T.brand},0 0 42px rgba(143,0,255,.55)`}}>BOARDROOM</div>
      </div>
      <div style={{fontSize:13,color:T.dim,marginTop:10}}>Pick a sport and two teams. Live data from the scores routes, 10,000 simulations.</div>
    </div>;
  const switcher=setLayout?<LayoutSwitch layout={layout} setLayout={setLayout}/>:null;
  const picker=<SportPicker sport={sport} league={league} onPick={onPickSport}/>;
  const fold=<PickerFold sport={sport} league={league} onPick={onPickSport}/>;
  const betsBtn=<button onClick={()=>onBets&&onBets()} style={{display:"grid",gridTemplateColumns:"auto minmax(0,1fr) auto",gap:12,alignItems:"center",width:"100%",marginTop:16,padding:"13px 14px",border:`1px solid ${T.chrome}`,background:"linear-gradient(90deg,rgba(143,0,255,.28),rgba(14,4,26,.7))",color:"#fff",cursor:"pointer",textAlign:"left",boxShadow:`0 0 18px rgba(143,0,255,.25)`}}>
      <span style={{fontSize:18}}>🎟</span>
      <span style={{minWidth:0}}><span style={{display:"block",fontFamily:F.d,fontSize:12,letterSpacing:3}}>BET SLIPS</span><span style={{display:"block",fontFamily:F.m,fontSize:11,color:T.dim,marginTop:3,lineHeight:1.4}}>Add your slips · auto-graded · leaderboards</span></span>
      <span style={{fontFamily:F.d,color:T.chrome}}>▸</span>
    </button>;
  const toolsBtn=<button onClick={()=>onTools&&onTools()} style={{display:"grid",gridTemplateColumns:"auto minmax(0,1fr) auto",gap:12,alignItems:"center",width:"100%",marginTop:8,padding:"13px 14px",border:`1px solid ${NEON.gold}99`,background:"linear-gradient(90deg,rgba(255,194,38,.14),rgba(14,4,26,.7))",color:"#fff",cursor:"pointer",textAlign:"left"}}>
      <span style={{fontSize:18}}>🧰</span>
      <span style={{minWidth:0}}><span style={{display:"block",fontFamily:F.d,fontSize:12,letterSpacing:3}}>TOOLS</span><span style={{display:"block",fontFamily:F.m,fontSize:11,color:T.dim,marginTop:3,lineHeight:1.4}}>The Book · Kalshi</span></span>
      <span style={{fontFamily:F.d,color:NEON.gold}}>▸</span>
    </button>;
  const tiles=cols=><ActionTiles cols={cols} onSlate={onSlate} onBest={onBest} onBets={onBets} onTools={onTools} slateOff={slateOff||field}/>;
  const slateNote=<>
    <div style={{fontSize:10,color:T.dim,marginTop:8}}>{field?`${lbl} is a leaderboard sport: no slate to rank.`:slateInfo?`● ${lbl} scan ready (${slateInfo.age} min old): opens instantly`:`${lbl}: pulled live from the scores routes (free), then cached for 20 minutes.`}</div>
    {slateErr&&<div style={{marginTop:10,padding:"10px 12px",border:"1px solid #FF335566",background:"rgba(255,51,85,.08)",fontSize:12,color:"#FF8095"}}>{slateErr}</div>}
  </>;
  const slatePanel=<Panel title="TODAY'S SLATE" right={lbl}>
      <div style={{fontSize:12,color:T.dim,lineHeight:1.7}}>{indiv?(sport==="Tennis"?"Every tennis match today and tomorrow, ranked by how sure the ratings are. Priced off the books like every v7 pick: a pick needs a price gap over the books' fair price, and stays practice until the market has proven itself.":"Every fight on the next UFC card, ranked by how sure the ratings are. Model picks: ESPN's UFC route posts no odds and no books are pulled for MMA, so these are the ratings' call, not price gaps."):`Scan every ${lbl} game on the board and rank them best to worst bet. Picks come from price gaps at the books, checked against the sim.`}</div>
      <div style={{display:"flex",gap:8,marginTop:12,flexWrap:"wrap"}}>
        {[["▤ SLATE",onSlate],["★ BEST OF SLATE",onBest]].map(([t,fn])=><button key={t} onClick={()=>fn&&fn()} disabled={slateOff} style={{flex:"1 1 150px",padding:"13px 10px",border:`1px solid ${T.chrome}`,background:"rgba(143,0,255,0.22)",color:"#fff",fontFamily:F.d,fontSize:12,letterSpacing:2,cursor:slateOff?"not-allowed":"pointer",opacity:slateOff?.5:1,boxShadow:"0 0 16px rgba(143,0,255,0.32)"}}>{t}</button>)}
      </div>
      <div style={{fontSize:10,color:T.dim,marginTop:8}}>{slateInfo?`● scan ready (${slateInfo.age} min old): opens instantly`:"Pulled live from the scores routes (free), then cached for 20 minutes."}</div>
      {slateErr&&<div style={{marginTop:10,padding:"10px 12px",border:"1px solid #FF335566",background:"rgba(255,51,85,.08)",fontSize:12,color:"#FF8095"}}>{slateErr}</div>}
    </Panel>;
  const matchupBody=<>
      <div style={{display:"flex",alignItems:"flex-end",gap:10}}>
        <div style={{flex:1,minWidth:0}}>
          <div style={{fontSize:11,color:AWAY_DEF,marginBottom:5}}>{indiv?(sport==="Tennis"?"player":"fighter"):"away"}</div>
          <input aria-label="away team" value={awayInput} onChange={e=>setAwayInput(e.target.value)} placeholder={ph[0]} onKeyDown={e=>e.key==="Enter"&&ok&&onFetch()} style={inp(AWAY_DEF)}/>
        </div>
        {!indiv&&<button onClick={()=>setIsNeutral(!isNeutral)} title="Toggle neutral venue" style={{width:42,height:42,flexShrink:0,marginBottom:0,border:`1px solid ${isNeutral?T.chrome:T.line}`,background:"none",color:isNeutral?T.chrome:T.dim,fontFamily:F.d,fontSize:14,cursor:"pointer",borderRadius:"50%"}}>{isNeutral?"N":"@"}</button>}{indiv&&<div style={{width:30,textAlign:"center",color:T.dim,fontFamily:F.d,paddingBottom:12}}>vs</div>}
        <div style={{flex:1,minWidth:0}}>
          <div style={{fontSize:11,color:HOME_DEF,marginBottom:5}}>{indiv?(sport==="Tennis"?"player":"fighter"):"home"}</div>
          <input aria-label="home team" value={homeInput} onChange={e=>setHomeInput(e.target.value)} placeholder={ph[1]} onKeyDown={e=>e.key==="Enter"&&ok&&onFetch()} style={inp(HOME_DEF)}/>
        </div>
      </div>
      {isNeutral&&!indiv&&<div style={{fontSize:11,color:T.chrome,textAlign:"center",marginTop:10}}>Neutral venue: home edge removed from the model.</div>}
      <button onClick={onFetch} disabled={!ok} style={{width:"100%",marginTop:16,padding:"14px",border:`1px solid ${ok?T.chrome:T.line}`,background:ok?"rgba(143,0,255,0.29)":"none",color:ok?"#fff":T.faint,fontFamily:F.d,fontSize:13,letterSpacing:3,cursor:ok?"pointer":"not-allowed",boxShadow:ok?"0 0 22px rgba(143,0,255,0.45),inset 0 0 18px rgba(143,0,255,0.18)":"none"}}>{loading?"LOADING…":"RUN SIMULATION"}</button>
      {error&&<div style={{marginTop:12,padding:"10px 12px",border:"1px solid #FF335566",background:"rgba(255,51,85,.08)",fontSize:12,color:"#FF8095"}}>{error}</div>}
    </>;
  const matchupPanel=<Panel title="MATCHUP INPUT" right={lbl}>{matchupBody}</Panel>;
  const matchupFold=<Panel style={{padding:simOpen?undefined:"0"}}>
      <button onClick={()=>setSimOpen(!simOpen)} aria-expanded={simOpen} style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) auto",gap:8,width:"100%",padding:simOpen?"0 0 12px":"13px 14px",border:"none",background:"none",color:T.chrome,fontFamily:F.d,fontSize:11,letterSpacing:2,cursor:"pointer",textAlign:"left"}}><span style={{overflowWrap:"anywhere"}}>SIMULATE A MATCHUP · {lbl}</span><span>{simOpen?"▴":"▾"}</span></button>
      {simOpen&&matchupBody}
    </Panel>;
  const games=dense=>field?<FieldBoard sport={sport} league={league}/>:<LiveScores dense={dense} sport={sport} league={league} onPick={onPick} onFinal={onFinal} onBox={onBox}/>;

  const fieldBoard=<FieldBoard sport={sport} league={league}/>;
  // what every home view carries (the same as Classic): the slate's status, the matchup sim, and today's full game list
  // (live, upcoming and finals, with SIM / BOX / FINAL REPORT and + on every team)
  const extras={slateNote,tiles:tiles(4),matchup:field?null:matchupFold,games:field?null:<LiveScores dense sport={sport} league={league} onPick={onPick} onFinal={onFinal} onBox={onBox}/>};
  const bookProps={sport,league,onPickSport,onPick,onBox,onSlate,onBest,onTools,onBetsTab:t=>onBetsTab?onBetsTab(t):onBets(),onToolsKalshi:onToolsKalshi||onTools,slateOff,field,fieldBoard,extras};
  if(layout==="terminal") return <Shell status="sportsbook" wide>{switcher}{hero(true)}<TerminalView {...bookProps}/></Shell>;
  if(layout==="feed") return <Shell status="sportsbook" wide>{switcher}{hero(true)}<FeedView {...bookProps}/></Shell>;
  if(layout==="arena") return <Shell status="live" wide>{switcher}{hero(true)}<ArenaView {...bookProps}/></Shell>;
  if(layout==="split") return <Shell status="standing by" wide>
    {switcher}{hero(true)}
    <div className="bb-split">
      <div className="bb-split-side">
        {tiles(2)}{slateNote}
        {!field&&<Panel title="MATCHUP INPUT" right={lbl}>{matchupBody}</Panel>}
      </div>
      <div className="bb-split-main">{picker}{games(false)}</div>
    </div>
  </Shell>;
  if(layout==="tabs"){
    const t=field&&tab!=="games"?"games":tab;
    const nav=(k,label,fn)=><button key={k} onClick={fn||(()=>setTab(k))} aria-pressed={!fn&&t===k} style={{minWidth:0,padding:"11px 2px",border:"none",borderBottom:`2px solid ${!fn&&t===k?T.chrome:"transparent"}`,background:!fn&&t===k?"rgba(143,0,255,.18)":"none",color:!fn&&t===k?"#fff":T.dim,fontFamily:F.d,fontSize:10,letterSpacing:1.5,cursor:"pointer",overflowWrap:"anywhere"}}>{label}</button>;
    return <Shell status="standing by">
      {switcher}{hero(true)}{fold}
      <nav aria-label="home sections" style={{position:"sticky",top:0,zIndex:5,display:"grid",gridTemplateColumns:"repeat(5,minmax(0,1fr))",marginTop:12,border:`1px solid ${T.line}`,background:"rgba(12,3,22,.96)"}}>
        {nav("games","GAMES")}{!field&&nav("slate","SLATE")}{!field&&nav("sim","SIM")}{nav("slips","SLIPS ▸",onBets)}{nav("tools","TOOLS ▸",onTools)}
      </nav>
      {t==="games"&&games(false)}
      {t==="slate"&&slatePanel}
      {t==="sim"&&matchupPanel}
    </Shell>;
  }
  if(layout==="compact") return <Shell status="standing by">
    {switcher}{hero(true)}{tiles(4)}{slateNote}{fold}
    {games(true)}
    {!field&&matchupFold}
  </Shell>;
  return <Shell status="standing by">
    {switcher}{hero(false)}{picker}{betsBtn}{toolsBtn}
    {field?<FieldBoard sport={sport} league={league}/>:<>{slatePanel}{matchupPanel}{games(false)}</>}
  </Shell>;
}
// ─── THE SPORT PICKER: a few sports; open one for its leagues (men's first, women's second), best-known first, the
// rest behind MORE, college and youth at the bottom. Picking a league narrows the slate and Today's Games to it.
function SportPicker({ sport, league, onPick, onChose }) {
  const here = placeOf(sport, league) || { key: MENU[0].key, women: false };
  const [open, setOpen] = useState(here.key), [women, setWomen] = useState(here.women);
  const [more, setMore] = useState(false), [q, setQ] = useState("");
  const m = menuFor(open), g = m[women && !m.mixed ? "women" : "men"], hasW = !m.mixed && (m.women.top.length + m.women.more.length + m.women.college.length) > 0;
  const isOn = x => x.sport === sport && (x.league || null) === (league || null);
  const inCat = key => { const mm = menuFor(key); return (mm.all && isOn(mm.all)) || ["men", "women"].some(gg => ["top", "more", "college"].some(p => mm[gg][p].some(isOn))); };
  // a sport opened: if nothing in it is picked yet, its "all" (or its first league) is picked so the screen follows
  const openCat = key => {
    setOpen(key); setMore(false); setQ("");
    const mm = menuFor(key);
    if (inCat(key)) { setWomen(placeOf(sport, league)?.women || false); return; }
    setWomen(false);
    const first = mm.all || mm.men.top[0] || mm.men.college[0] || mm.women.top[0];
    if (first) onPick(first.sport, first.league);
  };
  const setG = w => {
    setWomen(w); setMore(false); setQ("");
    const gg = m[w ? "women" : "men"], first = gg.top[0] || gg.college[0] || gg.more[0];
    if (first && !(m.all && isOn(m.all)) && !["top", "more", "college"].some(p => gg[p].some(isOn))) onPick(first.sport, first.league);
  };
  const chip = x => <button key={x.id} onClick={() => { onPick(x.sport, x.league); onChose && onChose(); }} aria-pressed={isOn(x)} title={x.name || x.label}
    style={{ minWidth: 0, padding: "8px 8px", border: `1px solid ${isOn(x) ? T.chrome : T.line}`, background: isOn(x) ? "rgba(143,0,255,0.28)" : "rgba(14,4,26,.6)", color: isOn(x) ? "#fff" : T.ink, fontFamily: F.m, fontSize: 11, lineHeight: 1.3, cursor: "pointer", textAlign: "left", overflowWrap: "break-word", boxShadow: isOn(x) ? "0 0 12px rgba(143,0,255,0.45)" : "none" }}>{x.label}</button>;
  // "More" holds several sports: each gets its own heading
  const grid = list => {
    const one = l => <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(128px,1fr))", gap: 6 }}>{l.map(chip)}</div>;
    if (!m.bySport) return one(list);
    const subs = [...new Set(list.map(x => x.sub))];
    return <div style={{ display: "grid", gap: 8 }}>{subs.map(sb => <div key={sb}><div style={{ fontSize: 9, color: T.faint, letterSpacing: 1.5, marginBottom: 4 }}>{String(sb).toUpperCase()}</div>{one(list.filter(x => x.sub === sb))}</div>)}</div>;
  };
  const head = t => <div style={{ fontFamily: F.d, fontSize: 9, color: T.faint, letterSpacing: 2, margin: "12px 0 6px" }}>{t}</div>;
  const fold = (on, set, label, n) => <button onClick={() => set(!on)} aria-expanded={on} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8, width: "100%", marginTop: 10, padding: "8px 10px", border: `1px dashed ${T.line}`, background: "none", color: T.dim, fontFamily: F.d, fontSize: 10, letterSpacing: 1.5, cursor: "pointer", textAlign: "left" }}><span style={oneLine}>{label} ({n})</span><span>{on ? "▴" : "▾"}</span></button>;
  const ql = q.trim().toLowerCase(), moreList = ql ? g.more.filter(x => `${x.label} ${x.name}`.toLowerCase().includes(ql)) : g.more;
  return <div>
    <div className="bb-cats" role="tablist" aria-label="sports" style={{ display: "grid", gap: 6 }}>
      {MENU.map(c => { const sel = open === c.key, has = inCat(c.key);
        return <button key={c.key} role="tab" aria-selected={sel} onClick={() => openCat(c.key)} style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, minWidth: 0, padding: "9px 2px 8px", border: `1px solid ${sel || has ? T.chrome : T.line}`, background: sel ? "rgba(143,0,255,0.25)" : "rgba(14,4,26,.6)", color: sel ? "#fff" : has ? T.ink : T.dim, fontFamily: F.d, fontSize: "clamp(9.5px,1.15vw,11px)", letterSpacing: .5, cursor: "pointer", whiteSpace: "nowrap", boxShadow: sel ? "0 0 14px rgba(143,0,255,0.54)" : "none" }}>
          <Ico>{c.icon}</Ico><span style={{ maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis" }}>{c.label}</span></button>; })}
    </div>
    <div style={{ marginTop: 8, padding: 10, border: `1px solid ${T.line}`, background: "rgba(14,4,26,.55)" }}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 10, alignItems: "center", marginBottom: 10 }}>
        <span style={{ ...oneLine, fontFamily: F.d, fontSize: 11, letterSpacing: 2, color: T.chrome }}>{m.label.toUpperCase()}</span>
        {hasW && <div role="group" aria-label="men or women" style={{ display: "grid", gridTemplateColumns: "repeat(2,auto)", border: `1px solid ${T.line}` }}>
          {[[false, "MEN"], [true, "WOMEN"]].map(([w, t]) => <button key={t} onClick={() => setG(w)} aria-pressed={women === w} style={{ padding: "6px 12px", border: "none", background: women === w ? "rgba(143,0,255,0.3)" : "none", color: women === w ? "#fff" : T.dim, fontFamily: F.d, fontSize: 10, letterSpacing: 1.5, cursor: "pointer" }}>{t}</button>)}
        </div>}
      </div>
      {grid([...(m.all && !women ? [m.all] : []), ...g.top])}
      {g.more.length > 0 && fold(more, setMore, m.key === "fighting" ? "MORE PROMOTIONS" : "MORE LEAGUES", g.more.length)}
      {more && <div style={{ marginTop: 8 }}>
        {g.more.length > 12 && <input aria-label="find a league" value={q} onChange={e => setQ(e.target.value)} placeholder="Find a league…" style={{ ...fieldStyle(), marginBottom: 8, padding: "8px 10px", fontSize: 12 }}/>}
        {moreList.length ? grid(moreList) : <div style={{ fontSize: 11, color: T.faint }}>Nothing matches.</div>}
      </div>}
      {g.college.length > 0 && <>{head(g.top.length || g.more.length ? "COLLEGE" : "")}{grid(g.college)}</>}
    </div>
  </div>;
}

// ─── THE CORNER SLIP: picks added with + wait here (bottom right) while you keep looking; OPEN SLIP takes them to
// NEW SLIP, where they're priced on Kalshi. The same picks either way.
function SlipDock({ onOpen }) {
  const cart = useCart(), [open, setOpen] = useState(true), n = useRef(cart.length);
  useEffect(() => { if (cart.length > n.current) setOpen(true); n.current = cart.length; }, [cart.length]);   // a new pick pops it open
  if (!cart.length) return null;
  const when = c => (c?.date ? whenTxt(c.date) : c?.title || "");
  return <>
    <div aria-hidden style={{ height: open ? Math.min(360, 120 + cart.length * 44) : 70 }}/>
    <div role="region" aria-label="your slip" style={{ position: "fixed", right: 16, bottom: "calc(16px + var(--bb-tick, 0px))", zIndex: 50, width: "min(340px, calc(100vw - 32px))", boxSizing: "border-box", border: `1px solid ${NEON.teal}`, background: "rgba(10,3,20,.96)", boxShadow: "0 0 24px rgba(23,242,208,.25), 0 10px 30px rgba(0,0,0,.6)", fontFamily: F.m }}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8, alignItems: "center", width: "100%", padding: "10px 12px", border: "none", background: "rgba(23,242,208,.10)", color: "#fff", cursor: "pointer", textAlign: "left" }}>
        <span style={{ ...oneLine, fontFamily: F.d, fontSize: 11, letterSpacing: 2 }}>SLIP · {cart.length} {cart.length === 1 ? "PICK" : "PICKS"}{cart.length > 1 ? " · PARLAY" : ""}</span>
        <span style={{ fontFamily: F.d, color: NEON.teal }}>{open ? "▾" : "▴"}</span>
      </button>
      {open && <div style={{ padding: "6px 12px 12px" }}>
        <div style={{ maxHeight: 220, overflowY: "auto" }}>
          {cart.map(x => <div key={x.key} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8, alignItems: "center", padding: "6px 0", borderBottom: `1px solid ${T.line}` }}>
            <div style={{ minWidth: 0 }}><div style={{ overflowWrap: "anywhere", lineHeight: 1.35, fontSize: 12, color: T.ink, fontWeight: 700 }}>{x.text}</div><div style={{ overflowWrap: "anywhere", fontSize: 10, color: T.faint }}>{x.choice ? `${x.choice.sport} · ${when(x.choice)}` : "typed pick"}</div></div>
            <button aria-label={`remove ${x.text}`} onClick={() => cartSet(_cart.filter(y => y.key !== x.key))} style={{ ...btnStyle(false), padding: "4px 8px", cursor: "pointer", color: T.dim }}>×</button>
          </div>)}
        </div>
        <button onClick={onOpen} style={{ width: "100%", marginTop: 10, padding: 11, border: `1px solid ${NEON.teal}`, background: "rgba(23,242,208,.16)", color: "#fff", fontFamily: F.d, fontSize: 11, letterSpacing: 2, cursor: "pointer" }}>OPEN SLIP · PRICE ON KALSHI ▸</button>
        <button onClick={() => cartSet([])} style={{ width: "100%", marginTop: 6, padding: 7, border: "none", background: "none", color: T.faint, fontFamily: F.d, fontSize: 10, letterSpacing: 1.5, cursor: "pointer" }}>CLEAR</button>
      </div>}
    </div>
  </>;
}

// ─── GOLF + RACING: a field of players, shown as a leaderboard (no two-sided game to simulate) ──────────────
// Each league's current event (its scoreboard with no date: the event this week, else the latest one), every
// league ESPN lists for the sport. Events in progress first, then the ones still to start, then the finished ones.
function FieldBoard({ sport, league = null }) {
  const [st, setSt] = useState({ sport, evs: null, err: null });
  const [open, setOpen] = useState({});
  useEffect(() => {
    let alive = true, timer = null;
    const pull = async () => {
      if (typeof document !== "undefined" && document.hidden) { timer = setTimeout(pull, 15000); return; }
      const R = ROUTES[sport];
      const res = await pool(R.leagues.filter(l => !league || l === league), 5, lg => getJSON(`${SITE_BASE}/${R.sport}/${lg}/scoreboard`).then(j => fieldBoard(j).map(e => ({ ...e, slug: lg, league: e.league || leagueName(sport, lg) }))).catch(() => null));
      if (!alive) return;
      const ok = res.filter(Boolean), seen = new Set(), rank = { in: 0, pre: 1, post: 2 };
      const evs = ok.flat().filter(e => !seen.has(e.id) && seen.add(e.id))
        .sort((a, b) => (rank[a.state] ?? 3) - (rank[b.state] ?? 3) || (a.state === "post" ? String(b.date).localeCompare(String(a.date)) : String(a.date).localeCompare(String(b.date))));
      setSt({ sport, evs, err: ok.length ? null : "Couldn't reach the scores routes. Retrying." });
      timer = setTimeout(pull, evs.some(e => e.state === "in") ? 60000 : 300000);
    };
    setSt({ sport, evs: null, err: null }); setOpen({});
    pull();
    return () => { alive = false; clearTimeout(timer); };
  }, [sport, league]);
  const cfg = SPORT_CFG[sport], evs = st.sport === sport ? st.evs : null, live = (evs || []).filter(e => e.state === "in").length;
  const when = e => e.state === "pre" ? `${etDayLabel(e.date)}${e.end && etDayLabel(e.end) !== etDayLabel(e.date) ? ` – ${etDayLabel(e.end)}` : ""}` : (e.detail || (e.state === "post" ? "Final" : "Live"));
  return <Panel title={live ? `LIVE NOW · ${live}` : "LEADERBOARDS"} right={`${cfg.label}${evs ? ` · ${evs.length} events` : ""}`} color={live ? NEON.red : T.chrome}>
    <div style={{ fontSize: 12, color: T.dim, lineHeight: 1.7, marginBottom: 10 }}>{sport === "Golf" ? "Every tour ESPN covers" : "Every series ESPN covers"}: this week's event (or the latest one) on each, live from the scores routes. A field of {sport === "Golf" ? "golfers" : "drivers"} has no two-sided game, so nothing here is simulated.</div>
    {!evs && !st.err && <div style={{ fontSize: 12, color: T.dim }}>Loading the {cfg.label} leaderboards…</div>}
    {st.err && <div style={{ fontSize: 12, color: "#FF8095" }}>{st.err}</div>}
    {evs && !evs.length && !st.err && <div style={{ fontSize: 12, color: T.dim }}>No {cfg.label} events on the board.</div>}
    <div style={{ display: "grid", gap: 8 }}>
      {(evs || []).map(e => { const all = !!open[e.id], rows = all ? e.rows : e.rows.slice(0, 10), c = e.state === "in" ? NEON.red : e.state === "post" ? NEON.green : T.chrome;
        return <div key={e.id} style={{ border: `1px solid ${c}66`, background: "rgba(14,4,26,.6)", padding: "10px 12px", minWidth: 0 }}>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 10, alignItems: "baseline" }}>
            <div style={{ fontFamily: F.d, fontSize: 12, letterSpacing: 1, color: "#fff", overflowWrap: "anywhere" }}>{e.name}</div>
            <div style={{ fontSize: 10, color: c, fontFamily: F.d, letterSpacing: 1, whiteSpace: "nowrap" }}>{e.state === "in" ? "● " : ""}{when(e)}</div>
          </div>
          <div style={{ fontSize: 10, color: T.faint, marginTop: 2 }}>{[e.league, e.session].filter(Boolean).join(" · ")}</div>
          {e.state === "pre" && !e.rows.length && <div style={{ fontSize: 11, color: T.dim, marginTop: 6 }}>Field not posted yet.</div>}
          {rows.length > 0 && <div style={{ display: "grid", gap: 2, marginTop: 8 }}>
            {rows.map((r, i) => <div key={i} style={{ display: "grid", gridTemplateColumns: "28px minmax(0,1fr) auto", gap: 8, fontSize: 12, color: r.win || (e.state === "post" && r.pos === 1) ? "#fff" : T.ink }}>
              <span style={{ fontFamily: F.d, color: T.dim, textAlign: "right" }}>{e.state === "pre" ? "" : r.pos ?? ""}</span>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={r.name}>{r.name}</span>
              <span style={{ fontFamily: F.d, fontWeight: 700, whiteSpace: "nowrap" }}>{r.score}{sport === "Golf" && r.rounds.length ? <span style={{ color: T.faint, fontWeight: 400 }}> · {r.rounds.join("-")}</span> : null}</span>
            </div>)}
          </div>}
          {e.rows.length > 10 && <button onClick={() => setOpen(o => ({ ...o, [e.id]: !all }))} style={{ marginTop: 8, padding: "5px 10px", border: `1px solid ${T.line}`, background: "none", color: T.dim, fontFamily: F.d, fontSize: 10, letterSpacing: 1.5, cursor: "pointer" }}>{all ? "TOP 10 ▴" : `ALL ${e.rows.length} ▾`}</button>}
        </div>; })}
    </div>
  </Panel>;
}

// ─── LOADING SCREEN ──────────────────────────────────────────────────────────
function LoadingScreen({awayName,homeName,sport}){
  const [step,setStep]=useState(0);
  const steps=[`Pulling ${awayName} lineup and stats`,`Pulling ${homeName} lineup and stats`,"Checking weather, officials, travel","Reading market signals and sharp money","Running 10,000 Monte Carlo sims"];
  useEffect(()=>{const iv=setInterval(()=>setStep(s=>Math.min(s+1,steps.length-1)),2600);return()=>clearInterval(iv);},[]);
  const ring=(r,d,dur,rev)=><circle cx="80" cy="80" r={r} fill="none" stroke={T.chrome} strokeWidth="2" strokeDasharray={d} style={{transformOrigin:"80px 80px",animation:`spin ${dur}s linear infinite ${rev?"reverse":""}`,filter:"drop-shadow(0 0 4px #8F00FF)"}}/>;
  return <Shell status="processing">
    <div style={{display:"flex",flexDirection:"column",alignItems:"center",padding:"44px 0 0"}}>
      <div style={{position:"relative",width:160,height:160}}>
        <svg width="160" height="160" viewBox="0 0 160 160">{ring(74,"60 405",5)}{ring(60,"4 8",14,true)}{ring(46,"90 200",3.2)}{ring(32,"2 5",20,true)}</svg>
        <div style={{position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center",fontSize:30}}><Ico>{SPORT_CFG[sport].icon}</Ico></div>
      </div>
      <div style={{fontFamily:F.d,fontSize:15,letterSpacing:2,marginTop:20,textAlign:"center"}}>{awayName} <span style={{color:T.dim}}>vs</span> {homeName}</div>
      <div style={{width:"100%",maxWidth:380,marginTop:26}}>
        {steps.map((s,i)=><div key={i} style={{display:"flex",gap:10,padding:"6px 0",fontSize:13,color:i<step?T.dim:i===step?"#fff":T.faint}}>
          <span style={{width:14,color:T.chrome}}>{i<step?"✓":i===step?">":""}</span>
          <span>{s}{i===step&&<span style={{animation:"blink 1s infinite"}}> █</span>}</span>
        </div>)}
        <div style={{height:3,marginTop:14,background:"rgba(143,0,255,0.22)"}}><div style={{height:"100%",width:`${((step+1)/steps.length)*100}%`,background:T.chrome,boxShadow:"0 0 10px #8F00FF",transition:"width 1s"}}/></div>
      </div>
    </div>
  </Shell>;
}

// ─── SLATE + BEST OF SLATE SCREENS ───────────────────────────────────────────
const GRADE = {
  A:      { c:"#2BFF88", t:"STRONG" },
  B:      { c:"#C27BFF", t:"SOLID" },
  C:      { c:"#FFC226", t:"LEAN" },
  PASS:   { c:"#8E7BA5", t:"NO EDGE" },
  PRACTICE:{ c:"#17F2D0", t:"PRACTICE" },
  "LEAN*":{ c:"#B7A6CC", t:"MODEL LEAN" },
  "—":    { c:"#FF5C7C", t:"NO DATA" },
};
const MKT_NAME = { ML:"MONEYLINE", SPR:"SPREAD", TOT:"TOTAL" };
const money = ev => `${ev >= 0 ? "+" : "-"}$${Math.abs(ev * 100).toFixed(2)}`;
const signed = (v, d = 1) => `${v >= 0 ? "+" : ""}${v.toFixed(d)}`;

function SlateLoading({ sport, status }) {
  const [step, setStep] = useState(0), [sec, setSec] = useState(0);
  const steps = [`Finding today's ${SPORT_CFG[sport].label} games`, "Pulling starters, lineups and injuries", "Checking weather, rest and travel", "Reading odds and sharp money", "Running 10,000 sims per game", "Ranking every game by the algo"];
  useEffect(() => { const iv = setInterval(() => setStep(s => Math.min(s + 1, steps.length - 2)), 7000); return () => clearInterval(iv); }, []);
  useEffect(() => { const iv = setInterval(() => setSec(s => s + 1), 1000); return () => clearInterval(iv); }, []);
  const ring = (r, d, dur, rev) => <circle cx="80" cy="80" r={r} fill="none" stroke={T.chrome} strokeWidth="2" strokeDasharray={d} style={{ transformOrigin: "80px 80px", animation: `spin ${dur}s linear infinite ${rev ? "reverse" : ""}`, filter: "drop-shadow(0 0 4px #8F00FF)" }} />;
  return <Shell status="scanning slate">
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "44px 0 0" }}>
      <div style={{ position: "relative", width: 160, height: 160 }}>
        <svg width="160" height="160" viewBox="0 0 160 160">{ring(74, "60 405", 5)}{ring(60, "4 8", 14, true)}{ring(46, "90 200", 3.2)}{ring(32, "2 5", 20, true)}</svg>
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 30 }}><Ico>{SPORT_CFG[sport].icon}</Ico></div>
      </div>
      <div style={{ fontFamily: F.d, fontSize: 15, letterSpacing: 2, marginTop: 20, textAlign: "center" }}>SCANNING {SPORT_CFG[sport].label} SLATE</div>
      <div style={{ width: "100%", maxWidth: 380, marginTop: 26 }}>
        {steps.map((s, i) => <div key={i} style={{ display: "flex", gap: 10, padding: "6px 0", fontSize: 13, color: i < step ? T.dim : i === step ? "#fff" : T.faint }}>
          <span style={{ width: 14, color: T.chrome }}>{i < step ? "✓" : i === step ? ">" : ""}</span>
          <span>{s}{i === step && <span style={{ animation: "blink 1s infinite" }}> █</span>}</span>
        </div>)}
        <div style={{ height: 3, marginTop: 14, background: "rgba(143,0,255,0.22)" }}><div style={{ height: "100%", width: `${((step + 1) / steps.length) * 100}%`, background: T.chrome, boxShadow: "0 0 10px #8F00FF", transition: "width 1s" }} /></div>
        <div style={{ fontSize: 11, color: T.dim, marginTop: 10, textAlign: "center" }}>{status || `Pulling the board from the live routes · ${sec}s`}</div>
      </div>
    </div>
  </Shell>;
}

const ErrorLine = ({ text }) => <div role="alert" style={{ marginTop: 10, padding: "9px 11px", border: "1px solid #FF335566", background: "rgba(255,51,85,.08)", fontSize: 12, color: "#FF8095", lineHeight: 1.5 }}>{text}</div>;

function GradeChip({ grade, small }) {
  const g = GRADE[grade] || GRADE.PASS;
  return <span style={{ display: "inline-block", padding: small ? "2px 7px" : "3px 9px", border: `1px solid ${g.c}`, color: g.c, background: `${g.c}18`, fontFamily: F.d, fontSize: small ? 9 : 10, letterSpacing: 1, boxShadow: grade === "A" ? `0 0 10px ${g.c}66` : "none", whiteSpace: "nowrap" }}>{grade === "A" || grade === "B" || grade === "C" ? `${grade} · ${g.t}` : g.t}</span>;
}

function marketLine(r, cfg) {
  const m = r.mkt, A = r.md.away.abbr, H = r.md.home.abbr, bits = [];
  if (m.awaySpread != null) bits.push(`${H} ${fmtLine(-m.awaySpread)}`);
  if (m.total != null) bits.push(`O/U ${m.total}`);
  if (m.homeML != null && m.awayML != null) bits.push(`ML ${A} ${fmtOdds(m.awayML)} / ${H} ${fmtOdds(m.homeML)}`);
  return bits.join(" · ");
}

function BetTable({ r }) {
  const cell = { fontSize: 11, padding: "5px 0", borderBottom: `1px solid ${T.line}` };
  const rows = [...r.bets].sort((a, b) => b.ev - a.ev);
  return <div style={{ marginTop: 10 }}>
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.9fr) .7fr .7fr .7fr .8fr", gap: "0 6px", color: T.dim, fontSize: 10 }}>
      <div style={cell}>bet</div><div style={{ ...cell, textAlign: "right" }}>algo</div><div style={{ ...cell, textAlign: "right" }}>priced</div><div style={{ ...cell, textAlign: "right" }}>edge</div><div style={{ ...cell, textAlign: "right" }}>EV</div>
      {rows.map(b => {
        const hit = r.pick && b.key === r.pick.key, col = b.ev > 0 ? "#2BFF88" : T.dim;
        return [
          <div key={b.key + "a"} style={{ ...cell, color: hit ? "#fff" : T.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{hit ? "▶ " : ""}{b.label}</div>,
          <div key={b.key + "b"} style={{ ...cell, textAlign: "right" }}>{pc(b.wc)}</div>,
          <div key={b.key + "c"} style={{ ...cell, textAlign: "right", color: T.dim }}>{pc(b.fair)}</div>,
          <div key={b.key + "d"} style={{ ...cell, textAlign: "right", color: col }}>{signed(b.edge)}</div>,
          <div key={b.key + "e"} style={{ ...cell, textAlign: "right", color: col }}>{signed(b.ev * 100)}%</div>,
        ];
      })}
    </div>
  </div>;
}

function WhyBlock({ r }) {
  return <div style={{ marginTop: 10 }}>
    {r.why.map((w, i) => <div key={i} style={{ fontSize: 12, color: T.ink, opacity: .9, lineHeight: 1.6, marginBottom: 6, paddingLeft: 12, textIndent: -12 }}>▸ {w}</div>)}
    {r.flags.map((f, i) => <div key={"f" + i} style={{ fontSize: 11, color: "#FFC226", lineHeight: 1.5, marginBottom: 4, paddingLeft: 12, textIndent: -12 }}>⚠ {f}</div>)}
  </div>;
}

// THE BLENDER: each technique's own number for the game, its weight in the pooled number, and how it votes on the pick
function BlenderBlock({ r, sport }) {
  if (!r.tech || !r.md) return null;
  const draw = !!SPORT_CFG[sport]?.hasDraw, W = r.blendW || {}, A = r.md.away.abbr, H = r.md.home.abbr;
  const Wsum = TECHS.reduce((s, t) => s + (r.tech[t.key]?.p ? W[t.key] || 0 : 0), 0) || 1;
  const pk = r.pick, vote = pk?.vote, vk = Object.fromEntries((vote?.votes || []).map(v => [v.key, v]));
  const pct = v => (v == null ? "–" : `${Math.round(v * 100)}%`);
  const rows = TECHS.map(t => ({ t, a: r.tech[t.key] })).filter(x => x.a?.p);
  const cell = { padding: "4px 6px", textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
  const voteCell = k => { const v = vk[k]; if (!pk) return "–"; if (k === "mkt") return "price"; if (!v) return "–"; return v.agree ? <span style={{ color: NEON.green }}>✓</span> : v.against ? <span style={{ color: NEON.red }}>✗</span> : <span style={{ color: T.faint }}>=</span>; };
  return <div style={{ marginTop: 10, border: `1px solid ${T.line}`, padding: "8px 10px" }}>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "baseline" }}>
      <span style={{ fontFamily: "Orbitron, sans-serif", fontSize: 10, letterSpacing: 1.5, color: T.chrome }}>THE BLENDER</span>
      {vote && vote.n > 0 && <span style={{ fontSize: 11, color: vote.ok ? NEON.green : NEON.gold }}>{vote.agree} of {vote.n} techniques back {pk.label.replace(/\s*\(.*\)$/, "")}{pk.venue === "kalshi" ? " at Kalshi's price" : ""}</span>}
    </div>
    <div style={{ overflowX: "auto", marginTop: 6 }}>
      <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 11, color: T.ink }}>
        <thead><tr style={{ color: T.faint, fontSize: 10 }}>
          <th style={{ ...cell, textAlign: "left" }}>TECHNIQUE</th><th style={cell}>{A}</th>{draw && <th style={cell}>DRAW</th>}<th style={cell}>{H}</th><th style={cell}>WEIGHT</th><th style={cell}>PICK</th>
        </tr></thead>
        <tbody>
          {rows.map(({ t, a }) => <tr key={t.key} style={{ borderTop: `1px solid ${T.line}` }} title={t.what}>
            <td style={{ ...cell, textAlign: "left", color: T.dim }}>{t.label}</td>
            <td style={cell}>{pct(a.p.a)}</td>{draw && <td style={cell}>{pct(a.p.d)}</td>}<td style={cell}>{pct(a.p.h)}</td>
            <td style={{ ...cell, color: (W[t.key] || 0) > 0 ? T.ink : T.faint }}>{(W[t.key] || 0) > 0 ? pct((W[t.key] || 0) / Wsum) : "votes"}</td>
            <td style={cell}>{voteCell(t.key)}</td>
          </tr>)}
          {r.blendP && <tr style={{ borderTop: `1px solid ${T.chrome}` }}>
            <td style={{ ...cell, textAlign: "left", color: T.chrome, fontWeight: 700 }}>Blended</td>
            <td style={{ ...cell, fontWeight: 700 }}>{pct(r.blendP.a)}</td>{draw && <td style={{ ...cell, fontWeight: 700 }}>{pct(r.blendP.d)}</td>}<td style={{ ...cell, fontWeight: 700 }}>{pct(r.blendP.h)}</td><td style={cell} /><td style={cell} />
          </tr>}
        </tbody>
      </table>
    </div>
    <div style={{ fontSize: 10, color: T.faint, marginTop: 6, lineHeight: 1.5 }}>Weights are learned from graded games: a technique only gets a say in the price after it beats the books on games it hadn't seen. Until then it still votes on the pick.{pk?.kAsk != null ? ` Kalshi asks ${Math.round(pk.kAsk * 100)}¢ for this bet${pk.venue === "kalshi" ? `, better than the books' ${fmtOdds(pk.bookOdds)} (an older entry: it was priced there)` : ""}.` : ""}</div>
  </div>;
}

function SlateRow({ r, sport, open, onToggle, onRunFull }) {
  const cfg = SPORT_CFG[sport], A = r.md.away, H = r.md.home, pk = r.pick, g = GRADE[r.grade] || GRADE.PASS;
  let head, sub, right = null;
  if (r.status === "bet") { head = pk.label; sub = `${MKT_NAME[pk.market]} · fair ${pc(pk.fair)} from ${pk.fairN} books · model ${pc(pk.modelP)} · stake ${pk.stake}u`; right = <div style={{ textAlign: "right" }}><div style={{ fontFamily: F.d, fontSize: 15, fontWeight: 700, color: g.c }}>{signed(pk.mev * 100)}%</div><div style={{ fontSize: 10, color: T.dim }}>GAP</div></div>; }
  else if (r.status === "pass") { head = r.practice ? "Practice pick" : r.gate ? "Under the pick bar" : "No value at these prices"; sub = `${r.practice ? "" : "closest: "}${pk.label} · ${gapWords(pk)}${Number.isFinite(pk.need7) && !r.practice ? ` · a bet at ${fmtOdds(pk.need7)} or better` : ""}`; }
  else if (r.status === "model") { const homeFav = r.pricing.pH >= r.pricing.pA; head = `Algo leans ${homeFav ? H.abbr : A.abbr}`; sub = `${pc(Math.max(r.pricing.pH, r.pricing.pA))} to win · no usable odds found, so there is nothing to price`; }
  else { head = "Not enough sourced data to simulate"; sub = r.flags[0] || ""; }
  const proj = r.proj ? `proj ${A.abbr} ${r.proj.away.toFixed(1)} – ${H.abbr} ${r.proj.home.toFixed(1)} · total ${r.proj.total.toFixed(1)}` : "";
  return <div style={{ marginBottom: 8, padding: "11px 12px", background: "rgba(14,4,26,.62)", border: `1px solid ${T.line}`, borderLeft: `3px solid ${g.c}`, boxShadow: r.grade === "A" ? `0 0 14px ${g.c}33` : "none" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <span style={{ fontFamily: F.d, fontSize: 12, color: T.dim, minWidth: 26 }}>#{r.rank}</span>
      <GradeChip grade={r.grade} small />
      <span style={{ flex: 1 }} />
      <span style={{ fontSize: 11, color: T.dim }}>{[r.time, r.neutral ? "NEUTRAL" : ""].filter(Boolean).join(" · ")}</span>
    </div>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 10, marginTop: 8 }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontFamily: F.d, fontSize: 12, color: T.dim, letterSpacing: 1 }}>{A.abbr} {r.neutral ? "vs" : "@"} {H.abbr} <span style={{ fontFamily: F.m, fontSize: 10, color: T.faint, letterSpacing: 0 }}>{A.name} at {H.name}</span></div>
        <div style={{ fontFamily: F.d, fontSize: 17, fontWeight: 700, color: r.status === "bet" ? "#fff" : T.dim, marginTop: 5, textShadow: r.status === "bet" ? `0 0 12px ${g.c}77` : "none" }}>{r.status === "bet" ? "▶ " : ""}{head}</div>
        <div style={{ fontSize: 11, color: T.dim, marginTop: 3, lineHeight: 1.5 }}>{sub}</div>
      </div>
      {right}
    </div>
    {proj && <div style={{ fontSize: 11, color: T.dim, marginTop: 6 }}>{proj}{marketLine(r, cfg) ? ` · market ${marketLine(r, cfg)}` : ""}</div>}
    <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
      <button onClick={onToggle} aria-expanded={open} style={{ padding: "5px 11px", border: `1px solid ${T.line}`, background: open ? "rgba(143,0,255,0.18)" : "none", color: T.chrome, fontSize: 11, cursor: "pointer" }}>{open ? "HIDE WHY ▴" : "WHY ▾"}</button>
      {r.sim && <button onClick={() => onRunFull(r)} style={{ padding: "5px 11px", border: `1px solid ${T.chrome}66`, background: "none", color: T.chrome, fontSize: 11, cursor: "pointer" }}>RUN FULL SIM ▸</button>}
    </div>
    {open && <div style={{ marginTop: 6, paddingTop: 8, borderTop: `1px solid ${T.line}` }}>
      <BlenderBlock r={r} sport={sport} />
      <WhyBlock r={r} />
      {r.bets.length > 0 && <BetTable r={r} />}
      {(A.goalie.name !== "TBD" || H.goalie.name !== "TBD") && <div style={{ fontSize: 10, color: T.faint, marginTop: 8 }}>{cfg.gkLabel}: {A.abbr} {A.goalie.name}{starterStat(A, sport) ? ` (${starterStat(A, sport)})` : ""} · {H.abbr} {H.goalie.name}{starterStat(H, sport) ? ` (${starterStat(H, sport)})` : ""}{r.venue ? ` · ${r.venue}` : ""}</div>}
      {r.note && <div style={{ fontSize: 10, color: T.faint, marginTop: 3 }}>{r.note}</div>}
    </div>}
  </div>;
}

// The engine's report card for this sport, from every graded game (data/learned.json): shown as is, good or bad.
function ReportCard({ sport }) {
  const c = LEARNED[sport]?.card, cv = LEARNED[sport]?.clv;
  if (!c || !(c.n >= 10)) return null;
  const u = SPORT_CFG[sport].unit, cells = [];
  // closing line value first: the measure that tells an edge from luck the fastest
  if (cv?.all?.n > 0) cells.push(["CLOSING LINE VALUE", `${cv.all.mean >= 0 ? "+" : ""}${(cv.all.mean * 100).toFixed(1)}%`, cv.all.n >= 30 ? (cv.all.mean > 0 ? NEON.green : NEON.red) : T.ink, `beat the close on ${Math.round(cv.all.beat * 100)}% of ${cv.all.n} bets${cv.all.n < V7.clvMin ? ` · ${V7.clvMin - cv.all.n} more before it can switch a market off` : ""}`]);
  for (const mk of ["ML", "SPR", "TOT"]) if (cv?.[mk]?.n >= 10) cells.push([`CLV · ${mk === "ML" ? "MONEYLINES" : mk === "SPR" ? "SPREADS" : "TOTALS"}`, `${cv[mk].mean >= 0 ? "+" : ""}${(cv[mk].mean * 100).toFixed(1)}%`, cv[mk].mean > 0 ? NEON.green : NEON.red, `±${(1.645 * cv[mk].se * 100).toFixed(1)}% (90%) · ${cv[mk].n} bets${LEARNED[sport]?.clvOff?.includes(mk) ? " · switched off" : ""}`]);
  { const lp = LEARNED[sport]?.livePrac; if (lp && (lp.n || lp.pending)) cells.push(["LIVE PRACTICE", lp.n ? `${lp.units >= 0 ? "+" : ""}${lp.units.toFixed(1)}u` : "0 graded", lp.n >= 30 ? (lp.units >= 0 ? NEON.green : NEON.red) : T.ink, `${lp.w}-${lp.l} on ${lp.n} graded live edges at the books' live price${lp.pending ? `, ${lp.pending} waiting on a final` : ""} · not bets`]); }
  // v7: the closing-line proof each market needs before its picks turn official
  { const c7 = LEARNED[sport]?.clv7;
    cells.push(["V7 PROOF", c7?.all?.n ? `${c7.all.mean >= 0 ? "+" : ""}${(c7.all.mean * 100).toFixed(1)}%` : "0 bets", provenOf(c7?.all) ? NEON.green : c7?.all?.n >= 30 && c7.all.mean < 0 ? NEON.red : T.ink,
      ["ML", "SPR", "TOT"].map(mk => { const x = c7?.[mk]; return `${mk === "ML" ? "ML" : mk === "SPR" ? "spreads" : "totals"} ${provenOf(x) ? "official" : `${x?.n || 0}/${V7.clvMin}`}`; }).join(" · ")]); }
  cells.push(["GAMES GRADED", String(c.n), T.ink, "every game, logged before it starts"]);
  if (c.mae) cells.push(["MARGIN MISS", `${c.mae[0].toFixed(1)} ${u}`, c.maeMkt ? (c.mae[0] <= c.maeMkt[0] ? NEON.green : T.ink) : T.ink, c.maeMkt ? `closing line missed by ${c.maeMkt[0].toFixed(1)}` : "average miss on the final margin"]);
  if (c.mae) cells.push(["TOTAL MISS", `${c.mae[1].toFixed(1)} ${u}`, c.maeMkt ? (c.mae[1] <= c.maeMkt[1] ? NEON.green : T.ink) : T.ink, c.maeMkt ? `closing total missed by ${c.maeMkt[1].toFixed(1)}` : "average miss on the final total"]);
  if (c.nMl >= 10) cells.push(["WIN % SCORE", c.llSim.toFixed(3), c.llSim <= c.llMkt ? NEON.green : T.ink, `market ${c.llMkt.toFixed(3)} · lower is better`]);
  const [w, l, p] = c.picks;
  if (w + l > 0) cells.push(["PICKS", `${w}-${l}${p ? `-${p}` : ""}`, c.units > 0 ? NEON.green : c.units < 0 ? NEON.red : T.ink, `${c.units > 0 ? "+" : ""}${c.units.toFixed(1)} units at the posted prices`]);
  if (c.ats[0] + c.ats[1] >= 10) cells.push(["VS THE SPREAD", `${c.ats[0]}-${c.ats[1]}`, T.ink, "when the sim was 2+ off the line"]);
  return <Panel title="ENGINE REPORT CARD" right={SPORT_CFG[sport].label}>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(132px,1fr))", gap: 8 }}>
      {cells.map(([k, v, col, d]) => <div key={k} style={{ minWidth: 0, border: `1px solid ${T.line}`, padding: "9px 10px", background: "rgba(9,2,17,.5)" }}>
        <div style={{ fontSize: 10, color: T.faint, letterSpacing: 1 }}>{k}</div>
        <div style={{ fontFamily: F.d, fontSize: 15, fontWeight: 700, color: col, marginTop: 3, overflowWrap: "anywhere" }}>{v}</div>
        <div style={{ fontSize: 10, color: T.dim, lineHeight: 1.45, marginTop: 3, overflowWrap: "anywhere" }}>{d}</div>
      </div>)}
    </div>
    <div style={{ fontSize: 11, color: T.dim, lineHeight: 1.6, marginTop: 10 }}>The closing line is the bar: it is the sharpest public forecast there is. Green means the engine beat it on that measure.</div>
  </Panel>;
}

function SlateFootnote({ ranked, sport }) {
  const sd = SPREAD_SD[sport], sc = ranked.scale;
  return <Panel title="HOW THIS IS RANKED">
    <div style={{ fontSize: 11, color: T.dim, lineHeight: 1.75 }}>
      <div>▸ Every game runs through the same factor engine and 10,000-run sim as the full sim. No AI picks anything: the inputs come straight from the live routes.</div>
      <div>▸ Team strength comes from every game of the season, adjusted for opponent, venue and recency{(POWER[sport] || POWER_DEF).mkt > 0 ? " (and each game's closing line)" : ""}, on top of each team's multi-season history.</div>
      <div>▸ The sim starts as {Math.round(blendW(sport) * 100)}% of the final number and the market price as {100 - Math.round(blendW(sport) * 100)}%: on thousands of past games the closing price out-predicted every model tested, so the sim has to earn more weight from graded games. A game with no value shows the price that would make it a bet.</div>
      <div>▸ Each bet is priced against the posted odds, using the sim's probability blended with the no-vig market price (the market knows injuries and roster news the stats can't; the blend weight is learned from graded games). Games rank by grade first (A, B, C), then by Kelly score: how far the algo's probability beats the price, scaled by the odds. A gap past 10 pts earns no extra credit and cannot grade A, and missing inputs cut the score.</div>
      <div>▸ Win, cover and over probabilities come from the algo's own score distribution for each game (a typical {SPORT_CFG[sport].label} game swings about ±{sd.m.toFixed(1)} on the margin and ±{sd.t.toFixed(1)} on the total). Overtime is settled by team strength; no home edge is applied at a neutral site.</div>
      {sc.mode === "slate" && <div>▸ The algo's scoring level sits {Math.abs((sc.median - 1) * 100).toFixed(0)}% {sc.median > 1 ? "above" : "below"} the market's on this board, past the 7% band it is trusted within, so projections are divided by ×{sc.s.toFixed(2)}. Picks reflect the algo's relative view.</div>}
      <div>▸ This is a lighter data pull than the full sim (no officials, advanced metrics or situational spots), so RUN FULL SIM can move a number.</div>
    </div>
  </Panel>;
}

// PRICE ALERTS (data/alerts.json, rebuilt every data run, about every 5 minutes): the best book price over the books'
// fair chance by the v7 gap, and key injury news the books' fair price hasn't moved on yet. Alerts, not picks: they show where a price is behind.
function useAlerts(){
  const [a,setA]=useState(null);
  useEffect(()=>{let on=true;const pull=()=>getJSON(`${DATA_BASE}/alerts.json?t=${Math.floor(Date.now()/60e3)}`).then(j=>on&&setA(j)).catch(()=>on&&setA(x=>x||{stale:[],news:[]}));pull();const t=setInterval(pull,120e3);return()=>{on=false;clearInterval(t);};},[]);
  return a;
}
// ---------- the ticker: what's worth betting right now, along the bottom of every screen ----------
// Official v7 picks (green) and price gaps (gold: the best price at any book, V7.minGap+ over the fresh books' fair
// price; teal "practice" until that market has proven itself on the closing line). Tap one to put it
// on the slip. Injury news joins only after its graded record earns it. Hidden when there's nothing.
const gapName = x => (x.market === "TOT" ? `${x.side === "over" ? "Over" : "Under"} ${x.line}` : x.market === "SPR" ? `${x.team} ${x.line > 0 ? "+" : ""}${x.line}` : x.side === "draw" ? "Draw" : `${x.team} ML`);
const alertLeg = x => ({ sport: x.sport, league: x.league, eventId: String(x.eventId), date: x.date, state: "pre", market: x.market === "TOT" ? "total" : x.market === "SPR" ? "spread" : x.side === "draw" ? "draw" : "ml",
  side: x.side, line: x.market === "ML" ? null : x.line, away: { name: x.awayName || x.away, abbr: x.away || "" }, home: { name: x.homeName || x.home, abbr: x.home || "" }, title: "" });
function BetTicker() {
  const a = useAlerts(), cart = useCart(), [hold, setHold] = useState(false);
  const items = useMemo(() => {
    if (!a) return [];
    const soon = x => { const t = Date.parse(x.date || ""); return !Number.isFinite(t) || t > Date.now(); };
    const picks = (a.picks || []).filter(soon).map(x => ({ id: `p${x.key}${x.market}${x.side}`, kind: "pick", x, leg: x.eventId && x.league && x.date ? alertLeg({ ...x, team: x.side === "home" ? x.home : x.away }) : null,
      text: `${x.sport} · ${gapName({ ...x, team: x.side === "home" ? x.home : x.away, line: x.line })} ${x.odds != null ? fmtAm(x.odds) : ""}${x.mev != null ? ` · gap +${(x.mev * 100).toFixed(1)}%` : ""}` }));
    // v7 practice picks (teal): every bar cleared but the closing-line proof; a 10%+ gap is a bad listing, never shown
    const prac = (a.practice || []).filter(soon).filter(x => !(gapOf(x) > V7.maxGap)).map(x => ({ id: `r${x.key}${x.market}${x.side}`, kind: "practice", x, leg: x.eventId && x.league && x.date ? alertLeg({ ...x, team: x.side === "home" ? x.home : x.away }) : null,
      text: `${x.sport} · ${gapName({ ...x, team: x.side === "home" ? x.home : x.away, line: x.line })} ${x.odds != null ? fmtAm(x.odds) : ""}${x.book ? ` ${x.book}` : ""}${x.mev != null ? ` · gap +${(x.mev * 100).toFixed(1)}%` : ""} · practice pick` }));
    const gaps = (a.stale || []).filter(soon).slice(0, 24).map(x => ({ id: `g${x.key}${x.market}${x.side}${x.line}`, kind: x.proven ? "gap" : "practice", x, leg: x.league && x.date ? alertLeg(x) : null,
      text: `${x.sport} · ${gapName(x)} · ${x.venue && x.venue !== "Kalshi" ? `${x.venue} ${fmtAm(x.price)}` : `Kalshi ${Math.round(x.ask * 100)}¢`} vs fair ${(x.fair * 100).toFixed(0)}% · +${(x.ev * 100).toFixed(1)}%` }));
    // injury news joins only once its graded record has earned it (newsGrade.proven): the ones not priced in yet
    const news = a.newsGrade?.proven ? (a.news || []).filter(x => x.unmoved).slice(0, 8).map(x => ({ id: `n${x.key}${x.player}`, kind: "news", x, leg: null, text: `${x.sport} · ${x.team}: ${x.player} ${x.to} · not priced in yet` })) : [];
    // a game is listed once: its strongest item (official, then a proven gap, practice, news; the bigger gap breaks a tie)
    const all = [...picks, ...prac, ...gaps, ...news], rank = { pick: 3, gap: 2, practice: 1, news: 0 }, best = new Map();
    for (const it of all) { const o = best.get(it.x.key); if (!o || rank[it.kind] > rank[o.kind] || (rank[it.kind] === rank[o.kind] && (gapOf(it.x) ?? 0) > (gapOf(o.x) ?? 0))) best.set(it.x.key, it); }
    return all.filter(it => best.get(it.x.key) === it);
  }, [a]);
  // Dec 13: always on screen. An empty strip that vanished read as broken, so with nothing worth betting it says so
  useEffect(() => { try { document.documentElement.style.setProperty("--bb-tick", a ? "36px" : "0px"); } catch (_) { /* fine */ } }, [!!a]);
  if (!a) return null;
  if (!items.length) {
    const age = a.updated ? Math.round((Date.now() - Date.parse(a.updated)) / 60e3) : null, fd = (a.feed || []).map(f => f.sport);
    return <>
      <div aria-hidden style={{ height: 36 }}/>
      <div role="status" aria-label="worth betting now" style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 45, height: 36, display: "flex", alignItems: "center", gap: 10, padding: "0 14px", background: "rgba(10,3,20,.97)", borderTop: `1px solid ${T.line}`, boxShadow: "0 -6px 18px rgba(0,0,0,.45)", fontFamily: F.m, fontSize: 12, color: T.dim, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        <b style={{ fontFamily: F.d, fontSize: 9.5, letterSpacing: 1.5, color: T.chrome, flex: "none" }}>NOTHING TO BET</b>
        <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>No official pick, practice pick or 2%+ price gap on a game still to come{fd.length ? ` · books feed behind for ${fd.join(", ")}` : ""}{age != null ? ` · checked ${age} min ago` : ""}</span>
      </div>
    </>;
  }
  const onSlip = new Set(cart.map(c => c.key));
  const C = { pick: NEON.green, gap: NEON.gold, practice: NEON.teal, news: NEON.red }, tag = { pick: "OFFICIAL", gap: "PRICE GAP", practice: "PRACTICE GAP", news: "NEWS" };
  const reduce = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const run = items.map(it => <button key={it.id} onClick={() => it.leg && cartToggle(it.leg)} disabled={!it.leg} title={it.leg ? "tap to put it on (or take it off) the slip" : ""}
    style={{ flex: "none", display: "inline-flex", alignItems: "center", gap: 8, height: 36, padding: "0 16px", border: "none", borderRight: `1px solid ${T.line}`, background: onSlip.has(pickKey(it.leg)) ? "rgba(23,242,208,.14)" : "none", color: T.ink, fontFamily: F.m, fontSize: 12, whiteSpace: "nowrap", cursor: it.leg ? "pointer" : "default" }}>
    <b style={{ fontFamily: F.d, fontSize: 9.5, letterSpacing: 1.5, color: C[it.kind] }}>{tag[it.kind]}</b><span>{it.text}</span>{onSlip.has(pickKey(it.leg)) && <span style={{ color: NEON.teal }}>✓</span>}
  </button>);
  const dur = Math.max(30, items.length * 7);
  return <>
    <div aria-hidden style={{ height: 36 }}/>
    <style>{`@keyframes bbTick{from{transform:translateX(0)}to{transform:translateX(-50%)}}`}</style>
    <div role="region" aria-label="worth betting now" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)} onTouchStart={() => setHold(true)} onTouchEnd={() => setTimeout(() => setHold(false), 2500)}
      style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 45, height: 36, overflowX: reduce ? "auto" : "hidden", overflowY: "hidden", background: "rgba(10,3,20,.97)", borderTop: `1px solid ${NEON.gold}66`, boxShadow: "0 -6px 18px rgba(0,0,0,.45)" }}>
      <div style={{ display: "inline-flex", animation: reduce ? "none" : `bbTick ${dur}s linear infinite`, animationPlayState: hold ? "paused" : "running" }}>
        <span style={{ display: "inline-flex", minWidth: "100vw" }}>{run}</span>{!reduce && <span aria-hidden style={{ display: "inline-flex", minWidth: "100vw" }}>{run}</span>}
      </div>
    </div>
  </>;
}
function AlertsPanel({sport}){
  const a=useAlerts();if(!a)return null;
  const st=(a.stale||[]).filter(x=>x.sport===sport),nw=(a.news||[]).filter(x=>x.sport===sport),fd=(a.feed||[]).find(x=>x.sport===sport);
  const age=a.updated?Math.round((Date.now()-Date.parse(a.updated))/60e3):null,c=x=>`${Math.round(x*100)}¢`,pc1=x=>`${(x*100).toFixed(1)}%`;
  return <Panel title="PRICE ALERTS" right={age!=null?`updated ${age} min ago`:""}>
    {fd&&<div style={{padding:"8px 10px",marginBottom:6,borderLeft:`3px solid ${NEON.gold}`,background:"rgba(255,194,38,.07)",fontSize:12.5,color:T.ink,lineHeight:1.5,overflowWrap:"anywhere"}}><b style={{color:NEON.gold}}>Sportsbook feed is behind</b>: {fd.mins==null?"no pull today yet":`last pulled ${fd.mins} min ago`}. Without 6+ fresh books every bet here reads as a pass until it catches up.</div>}
    {!st.length&&!nw.length&&!fd&&<div style={{fontSize:12,color:T.dim,lineHeight:1.6}}>Nothing right now: no book's price is 2%+ over the books' fair price (6+ fresh books, or 4+ with Pinnacle or Circa), and no key injury news is waiting to be priced in.</div>}
    {st.map((x,i)=><div key={"s"+i} style={{padding:"8px 10px",marginBottom:6,borderLeft:`3px solid ${NEON.green}`,background:"rgba(43,255,136,.07)",minWidth:0}}>
      <div style={{fontSize:12.5,color:T.ink}}><b style={{color:NEON.green}}>{gapName(x)}</b> at {x.venue||"Kalshi"} {x.venue==="Kalshi"||!x.venue?`${c(x.ask)} (fee in)`:fmtAm(x.price)} vs a fair {pc1(x.fair)}{x.books?` from ${x.books} books`:""}</div>
      <div style={{fontSize:10.5,color:T.dim,marginTop:2}}>{x.away} @ {x.home} · {x.time||x.day} · EV +{(x.ev*100).toFixed(1)}%{x.proven===false?" · practice: this market hasn't proven itself on the closing line yet":""}</div>
    </div>)}
    {nw.length>0&&a.newsGrade&&<div style={{fontSize:10.5,color:T.faint,margin:"2px 0 6px",lineHeight:1.5,overflowWrap:"anywhere"}}>News alerts, graded: {a.newsGrade.n?`${a.newsGrade.n} so far · books moved the way the news points ${a.newsGrade.movedWay??"–"}% of the time · betting the side it favours: ${a.newsGrade.clv!=null?`closing-line value ${a.newsGrade.clv>=0?"+":""}${(a.newsGrade.clv*100).toFixed(1)}%`:"no closing line yet"}, ${a.newsGrade.units>=0?"+":""}${a.newsGrade.units}u${a.newsGrade.unmoved.n?` (the "not priced in" ones: ${a.newsGrade.unmoved.n}, ${a.newsGrade.unmoved.units>=0?"+":""}${a.newsGrade.unmoved.units}u${a.newsGrade.unmoved.clv!=null?`, CLV ${(a.newsGrade.unmoved.clv*100).toFixed(1)}%`:""})`:""}`:"none graded yet"}. {a.newsGrade.proven?"They've earned a place on the ticker.":"Off the ticker until 50 are graded with closing-line value of 0 or better."}</div>}
    {nw.map((x,i)=><div key={"n"+i} style={{padding:"8px 10px",marginBottom:6,borderLeft:`3px solid ${x.unmoved?NEON.gold:T.faint}`,background:x.unmoved?"rgba(255,194,38,.07)":"rgba(14,4,26,.5)",minWidth:0}}>
      <div style={{fontSize:12.5,color:T.ink}}><b style={{color:x.unmoved?NEON.gold:T.ink}}>{x.team}</b> · {x.player}{x.pos?` (${x.pos})`:""}: {x.from} → {x.to}{x.rating?` · rated ${x.rating}`:""}</div>
      <div style={{fontSize:10.5,color:T.dim,marginTop:2}}>{x.before!=null?(x.src==="books"?`books' fair for ${x.team} ${pc1(x.before)} → ${pc1(x.now)} in ${x.mins} min: ${x.unmoved?"not priced in yet":`moved ${x.move>0?"+":""}${(x.move*100).toFixed(1)} pts, priced in`}`:`Kalshi ${x.team} ${c(x.before)} → ${c(x.now)} in ${x.mins} min: ${x.unmoved?"not priced in yet":`moved ${x.move>0?"+":""}${Math.round(x.move*100)}¢, priced in`}`):"no price history for this game yet"} · {x.time||x.day}</div>
      {x.note&&<div style={{fontSize:10.5,color:T.faint,marginTop:2,overflowWrap:"anywhere"}}>{x.note}</div>}
    </div>)}
    <div style={{fontSize:10,color:T.faint,marginTop:6,lineHeight:1.5}}>Alerts point at prices that are behind the information; they aren't picks. A key player's news usually moves the sharp books within minutes.</div>
  </Panel>;
}
function SlateScreen({ ranked, sport, meta, onBack, onBest, onRunFull, onRefresh, refreshing, err }) {
  const cfg = SPORT_CFG[sport], [open, setOpen] = useState({});
  const rows = ranked.rows, c = ranked.counts;
  const heads = { bet: "OFFICIAL PICKS", model: "MODEL LEAN · NO ODDS", pass: "PRACTICE PICKS AND PASSES", nodata: "NOT ENOUGH DATA" };
  const when = meta.t ? new Date(meta.t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";
  const btn = { padding: "6px 12px", border: `1px solid ${T.chrome}66`, background: "none", color: T.chrome, fontSize: 11, cursor: "pointer" };
  let last = null;
  return <Shell status="slate ready">
    <Panel style={{ marginTop: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <div style={{ fontFamily: F.d, fontWeight: 900, fontSize: 22, letterSpacing: 3, color: "#fff", textShadow: `0 0 14px ${T.brand}` }}><Ico>{cfg.icon}</Ico> {cfg.label} SLATE</div>
        <div style={{ fontSize: 11, color: T.dim }}>{meta.slateDate || ""}</div>
      </div>
      <div style={{ fontSize: 12, color: T.dim, marginTop: 8 }}>{rows.length} game{rows.length === 1 ? "" : "s"} · {c.bet} value play{c.bet === 1 ? "" : "s"}{c.pass ? ` · ${c.pass} no edge` : ""}{c.model ? ` · ${c.model} model-only` : ""}{c.nodata ? ` · ${c.nodata} no data` : ""}{when ? ` · scanned ${when}` : ""}</div>
      <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap", alignItems: "center" }}>
        <button onClick={onBack} style={btn}>◂ BACK</button>
        <button onClick={onBest} style={{ ...btn, borderColor: "#2BFF8899", color: "#2BFF88" }}>★ BEST OF SLATE</button>
        <button onClick={onRefresh} disabled={refreshing} style={{ ...btn, opacity: refreshing ? .5 : 1 }}>{refreshing ? "SCANNING…" : "↻ REFRESH"}</button>
      </div>
      {err && <ErrorLine text={err} />}
    </Panel>
    <AlertsPanel sport={sport} />
    {rows.length === 0 && <Panel><div style={{ fontSize: 13, color: T.dim, padding: "18px 0", textAlign: "center" }}>No {cfg.label} games with usable data were found for this slate. Hit refresh to scan again.</div></Panel>}
    <div style={{ marginTop: 14 }}>
      {rows.map(r => {
        const head = r.status !== last ? <div key={"h" + r.status} style={{ fontFamily: F.d, fontSize: 10, letterSpacing: 2, color: T.chrome, margin: "16px 0 8px" }}>{heads[r.status]} · {c[r.status]}</div> : null;
        last = r.status;
        return [head, <SlateRow key={r.id} r={r} sport={sport} open={!!open[r.id]} onToggle={() => setOpen(o => ({ ...o, [r.id]: !o[r.id] }))} onRunFull={onRunFull} />];
      })}
    </div>
    {rows.length > 0 && <ReportCard sport={sport} />}
    {rows.length > 0 && <SlateFootnote ranked={ranked} sport={sport} />}
    {meta.sources && meta.sources.length > 0 && <div style={{ fontSize: 10, color: T.faint, marginTop: 10 }}>sources: {meta.sources.join(" · ")}</div>}
  </Shell>;
}

function BestPickScreen({ ranked, sport, meta, onBack, onSlate, onRunFull, onRefresh, refreshing, err }) {
  const cfg = SPORT_CFG[sport], r = ranked.best, rows = ranked.rows;
  const btn = { padding: "10px 16px", border: `1px solid ${T.chrome}`, background: "rgba(143,0,255,0.25)", color: "#fff", fontFamily: F.d, fontSize: 11, letterSpacing: 2, cursor: "pointer" };
  const ghost = { padding: "10px 16px", border: `1px solid ${T.line}`, background: "none", color: T.dim, fontFamily: F.d, fontSize: 11, letterSpacing: 2, cursor: "pointer" };
  const header = <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}>
    <div style={{ fontFamily: F.d, fontWeight: 900, fontSize: 20, letterSpacing: 3, color: "#fff", textShadow: `0 0 14px ${T.brand}` }}>★ BEST OF SLATE</div>
    <div style={{ fontSize: 11, color: T.dim }}><Ico>{cfg.icon}</Ico> {cfg.label}{meta.slateDate ? ` · ${meta.slateDate}` : ""}</div>
  </div>;
  const footer = <div style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
    {r && r.sim && <button onClick={() => onRunFull(r)} style={btn}>RUN FULL SIM ▸</button>}
    <button onClick={onSlate} style={ghost}>▤ FULL SLATE</button>
    <button onClick={onBack} style={ghost}>◂ BACK</button>
    <button onClick={onRefresh} disabled={refreshing} style={{ ...ghost, opacity: refreshing ? .5 : 1 }}>{refreshing ? "SCANNING…" : "↻ REFRESH"}</button>
  </div>;
  const algo = <div style={{ marginTop: 12 }}>{err && <ErrorLine text={err} />}</div>;

  if (!r) {                                                    // nothing simulated or nothing to say
    const closest = rows.find(x => x.status === "pass");
    return <Shell status="best of slate">
      <Panel style={{ marginTop: 16 }} color="#8E7BA5">
        {header}
        <div style={{ textAlign: "center", padding: "26px 0 10px" }}>
          <div style={{ fontFamily: F.d, fontSize: 24, fontWeight: 900, color: T.dim, letterSpacing: 3 }}>NO PLAY</div>
          <div style={{ fontSize: 13, color: T.dim, marginTop: 10, lineHeight: 1.7 }}>{rows.length ? `The algo finds no bet worth making on this ${cfg.label} slate at the posted prices.` : `No ${cfg.label} games with usable data were found for this slate.`}</div>
          {closest && <div style={{ fontSize: 12, color: T.dim, marginTop: 10, lineHeight: 1.6 }}>Closest: {closest.md.away.abbr} @ {closest.md.home.abbr}, {closest.pick.label} ({gapWords(closest.pick)}){closest.practice ? `. ${closest.gate}.` : Number.isFinite(closest.pick.need7) ? `. It becomes a bet at ${fmtOdds(closest.pick.need7)} or better.` : closest.gate ? `. ${closest.gate}.` : ""}</div>}
        </div>
        {algo}{footer}
      </Panel>
    </Shell>;
  }
  const g = GRADE[r.grade] || GRADE.PASS, pk = r.pick, A = r.md.away, H = r.md.home;
  const lean = r.status === "model", fav = lean ? (r.pricing.pH >= r.pricing.pA ? H : A) : null;
  const tile = (label, val, sub, col = "#fff") => <div style={{ flex: 1, minWidth: 130, textAlign: "center", padding: "10px 6px", border: `1px solid ${g.c}44`, background: `${g.c}0D` }}>
    <div style={{ fontFamily: F.d, fontSize: 19, fontWeight: 700, color: col, textShadow: `0 0 10px ${col}66` }}>{val}</div>
    <div style={{ fontSize: 10, color: T.dim, marginTop: 4 }}>{label}</div>{sub && <div style={{ fontSize: 10, color: T.faint, marginTop: 1 }}>{sub}</div>}
  </div>;
  const runners = rows.filter(x => x !== r && x.status === "bet").slice(0, 2);
  return <Shell status="best of slate">
    <Panel style={{ marginTop: 16 }} color={g.c}>
      {header}
      <div style={{ textAlign: "center", padding: "18px 0 6px" }}>
        <div style={{ display: "flex", justifyContent: "center", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <GradeChip grade={r.grade} />
          <span style={{ fontSize: 11, color: T.dim }}>{lean ? "model lean, no odds to price" : `#1 of ${rows.length} on the board`}</span>
        </div>
        <div style={{ fontSize: 12, color: T.dim, marginTop: 14 }}>{A.abbr} {r.neutral ? "vs" : "@"} {H.abbr}{r.time ? ` · ${r.time}` : ""}</div>
        <div style={{ fontFamily: F.d, fontWeight: 900, fontSize: "clamp(26px,7.5vw,40px)", color: "#fff", marginTop: 6, lineHeight: 1.15, textShadow: `0 0 18px ${g.c}AA` }}>{lean ? `${fav.abbr} to win` : pk.label}</div>
        <div style={{ fontSize: 11, color: g.c, letterSpacing: 2, marginTop: 6 }}>{lean ? "ALGO LEAN" : MKT_NAME[pk.market]}</div>
      </div>
      {!lean && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
        {tile("PRICE GAP", `${signed(pk.mev * 100)}%`, `${fmtOdds(pk.odds)} vs fair`, g.c)}
        {tile("FAIR PRICE", pc(pk.fair), `${pk.fairN} fresh books, no vig`, T.ink)}
        {tile("MODEL (RECALIBRATED)", pc(pk.modelP), pk.push > 0.005 ? `push ${pc(pk.push)}` : "a check, not the pick", T.ink)}
        {tile("STAKE", `${pk.stake}u`, "quarter Kelly at fair", g.c)}
      </div>}
      {lean && <div style={{ display: "flex", gap: 8, marginTop: 10 }}>{tile("ALGO WIN PROBABILITY", pc(Math.max(r.pricing.pH, r.pricing.pA)), "", g.c)}{tile("PROJECTED", `${A.abbr} ${r.proj.away.toFixed(1)} – ${H.abbr} ${r.proj.home.toFixed(1)}`, `total ${r.proj.total.toFixed(1)}`, T.ink)}</div>}
      <div style={{ marginTop: 16, paddingTop: 12, borderTop: `1px solid ${T.line}` }}>
        <div style={{ fontFamily: F.d, fontSize: 11, letterSpacing: 2, color: g.c, marginBottom: 6 }}>WHY</div>
        <BlenderBlock r={r} sport={sport} />
      <WhyBlock r={r} />
      </div>
      {runners.length > 0 && <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${T.line}` }}>
        <div style={{ fontFamily: F.d, fontSize: 11, letterSpacing: 2, color: T.chrome, marginBottom: 6 }}>NEXT BEST</div>
        {runners.map(x => <div key={x.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12, color: T.dim, padding: "4px 0" }}><span>#{x.rank} {x.md.away.abbr} @ {x.md.home.abbr}: <span style={{ color: T.ink }}>{x.pick.label}</span></span><span style={{ color: (GRADE[x.grade] || GRADE.PASS).c }}>{x.pick.mev != null ? `${signed(x.pick.mev * 100)}% gap` : "no books"}</span></div>)}
      </div>}
      {algo}{footer}
    </Panel>
    <div style={{ fontSize: 10, color: T.dim, marginTop: 10, lineHeight: 1.6 }}>Picked by the sim, not by Claude: best grade, then highest Kelly score, of {rows.length} games. Inputs from the live routes.{meta.sources && meta.sources.length ? ` Sources: ${meta.sources.join(" · ")}.` : ""}</div>
  </Shell>;
}

// ─── SIM RESULTS SCREEN ──────────────────────────────────────────────────────
// ─── STARTER DISPLAY HELPERS (a missing stat is shown as missing, never as a made-up number) ─────────────────
const dec3 = x => x.toFixed(3).replace(/^0/, "");
function gkTiles(t, sport) {
  const g = t.goalie, out = [];
  if (sport === "MLB") { if (g.gaa != null) out.push([g.gaa.toFixed(2), "ERA"]); if (g.n != null) out.push([Math.round(g.n), "IP"]); }
  else if (sport === "NHL") { if (g.svPct != null) out.push([dec3(g.svPct), "SV%"]); if (g.gaa != null) out.push([g.gaa.toFixed(2), "GAA"]); if (g.n != null) out.push([Math.round(g.n), "GS"]); }
  else if (sport === "Soccer") { if (g.gaa != null) out.push([g.gaa.toFixed(2), "GA/G"]); if (g.svPct != null) out.push([`${Math.round(g.svPct * 100)}%`, "SAVED"]); if (g.n != null) out.push([Math.round(g.n), "MP"]); }
  else if (g.svPct != null) out.push([`${(g.svPct * 100).toFixed(1)}%`, sport === "NFL" || sport === "CFB" ? "comp" : "FG%"]);
  if (t.has.rating) out.push([g.rating, "rtg"]);
  return out;
}
const starterStat = (t, sport) => gkTiles(t, sport).filter(([, l]) => l !== "rtg").map(([v, l]) => `${l} ${v}`).join(" · ");
// elite / solid / shaky from the engine's own starter rate (ERA / save % ratio to league) or, for QBs and stars, the rating
function gkQuality(t, sport, sp) {
  if (sp != null) return sp < 0.85 ? "elite" : sp < 1.10 ? "solid" : "shaky";
  return t.has.rating ? (t.goalie.rating >= 85 ? "elite" : t.goalie.rating >= 72 ? "solid" : "shaky") : "—";
}

// The current lines under the projection: total, spread and the favorite's price, each next to the model's number.
function MarketLines({ md, sim, sport, A, H, AWAY_C, HOME_C }) {
  const m = md.priced || {}, pb = md.publicBetting || {}, cfg = SPORT_CFG[sport];
  const tot = m.total ?? num(pb.ou?.total, null), aS = m.awaySpread ?? num(pb.ats?.awaySpread, null), aML = m.awayML ?? num(pb.ml?.awayML, null), hML = m.homeML ?? num(pb.ml?.homeML, null);
  const fo = o => o == null ? "" : fmtOdds(o), sg = x => (x > 0 ? "+" : "") + x;
  const xT = sim.avgHome + sim.avgAway, mm = sim.avgHome - sim.avgAway;
  if (tot == null && aS == null && aML == null && hML == null) return <div style={{ fontSize: 11, color: T.dim, textAlign: "center", marginTop: 14, paddingTop: 12, borderTop: `1px solid ${T.line}` }}>No lines posted for this game yet.</div>;
  const homeFav = aML != null && hML != null ? hML < aML : aS != null ? aS > 0 : mm >= 0;
  const cell = (label, main, sub, col) => <div style={{ flex: "1 1 150px", padding: "10px 8px", border: `1px solid ${T.line}`, background: "rgba(143,0,255,0.06)", textAlign: "center" }}>
    <div style={{ fontSize: 10, color: T.dim, letterSpacing: 1.5 }}>{label}</div>
    <div style={{ fontFamily: F.d, fontSize: 16, fontWeight: 700, color: col, marginTop: 4 }}>{main}</div>
    {sub && <div style={{ fontSize: 10, color: T.faint, marginTop: 3, lineHeight: 1.5 }}>{sub}</div>}
  </div>;
  return <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14, paddingTop: 12, borderTop: `1px solid ${T.line}` }}>
    {tot != null && cell("OVER / UNDER", `${tot}`, `o ${fo(m.overOdds) || "—"} · u ${fo(m.underOdds) || "—"} · model ${xT.toFixed(1)}`, T.ink)}
    {aS != null && cell("SPREAD", `${A.abbr} ${sg(aS)} · ${H.abbr} ${sg(-aS)}`, `${fo(m.awaySpreadOdds) || "—"} / ${fo(m.homeSpreadOdds) || "—"} · model ${mm >= 0 ? H.abbr : A.abbr} by ${Math.abs(mm).toFixed(1)}`, T.ink)}
    {(aML != null || hML != null) && cell("FAVORITE", `${homeFav ? H.abbr : A.abbr} ${fo(homeFav ? hML : aML)}`, `${homeFav ? A.abbr : H.abbr} ${fo(homeFav ? aML : hML)}${cfg.hasDraw && m.drawML != null ? ` · draw ${fo(m.drawML)}` : ""} · model ${(homeFav ? sim.homeWin : sim.awayWin).toFixed(1)}%`, homeFav ? HOME_C : AWAY_C)}
  </div>;
}
// MATCHUPS & MISMATCHES: each side's offense against the other's defense, unit by unit, with league ranks; then how
// each team plays and where its style runs into the other's scheme. Display only.
function MatchupsPanel({R,sport,AWAY_C,HOME_C}){
  if(!R)return null;
  const col=s=>s==="away"?AWAY_C:s==="home"?HOME_C:T.dim,[OFF,DEF]=muSideWords(sport);
  const Cell=({c,color,al})=><div style={{minWidth:0,textAlign:al}}>
    <div style={{fontFamily:F.d,fontSize:13,color,lineHeight:1.25}}>{c.val}</div>
    <div style={{fontSize:10,color:T.dim,lineHeight:1.3}}>{c.label}</div>
    {c.rankTxt&&<div style={{fontSize:10,color:T.faint}}>{c.rankTxt}</div>}
  </div>;
  const Row=({u})=>{const e=muEdgeTeam(R,u),ec=col(e);return <div style={{padding:"8px 0",borderTop:`1px solid ${T.line}`}}>
    <div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"baseline",marginBottom:5}}>
      <span style={{fontSize:11,color:T.ink,minWidth:0}}>{u.label}</span>
      <span style={{fontSize:9,fontFamily:F.d,letterSpacing:1,whiteSpace:"nowrap",padding:"2px 6px",border:`1px solid ${e?ec+"99":T.line}`,color:e?ec:T.dim,background:e?`${ec}14`:"none"}}>{muTagTxt(R,u).toUpperCase()}</span>
    </div>
    <div style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) auto minmax(0,1fr)",gap:8,alignItems:"start"}}>
      <Cell c={u.o} color={col(u.att)} al="left"/><span style={{fontSize:10,color:T.faint,paddingTop:2}}>vs</span><Cell c={u.d} color={col(u.def)} al="right"/>
    </div>
  </div>;};
  const Block=({att})=>{const def=att==="away"?"home":"away",us=R.units.filter(u=>u.att===att);if(!us.length)return null;return <div style={{minWidth:0}}>
    <div style={{fontFamily:F.d,fontSize:11,letterSpacing:1.5,marginBottom:4}}><span style={{color:col(att)}}>{R.nm[att]} {OFF.toUpperCase()}</span><span style={{color:T.faint}}> vs </span><span style={{color:col(def)}}>{R.nm[def]} {DEF.toUpperCase()}</span></div>
    {us.map((u,i)=><Row key={i} u={u}/>)}
  </div>;};
  const Ident=({side})=>{const I=R.identity[side];return <div style={{minWidth:0,padding:"9px 11px",border:`1px solid ${T.line}`,borderLeft:`3px solid ${col(side)}`,background:"rgba(14,4,26,.5)"}}>
    <div style={{fontFamily:F.d,fontSize:12,color:col(side),marginBottom:4}}>{R.nm[side]} · HOW THEY PLAY</div>
    {I.off.length>0&&<div style={{fontSize:12,color:T.ink,lineHeight:1.6}}><span style={{color:T.dim}}>{OFF}: </span>{I.off.join(" · ")}</div>}
    {I.def.length>0&&<div style={{fontSize:12,color:T.ink,lineHeight:1.6,marginTop:3}}><span style={{color:T.dim}}>{DEF}: </span>{I.def.join(" · ")}</div>}
    {!I.off.length&&!I.def.length&&<div style={{fontSize:12,color:T.dim}}>Near the middle of the league in most areas.</div>}
  </div>;};
  return <Panel title="MATCHUPS & MISMATCHES" right={R.season?.name?`${R.season.name} · ${muN(R)} teams`:`${muN(R)} teams`}>
    {R.top.length>0?<div style={{display:"grid",gap:6,marginBottom:12}}>{R.units.filter(u=>Math.abs(u.edge)>=0.18).sort((a,b)=>Math.abs(b.edge)-Math.abs(a.edge)).slice(0,4).map((u,i)=>{const e=muEdgeTeam(R,u);return <div key={i} style={{fontSize:12,color:T.ink,lineHeight:1.55,padding:"7px 10px",borderLeft:`3px solid ${col(e)}`,background:`${col(e)}10`}}>{R.top[i]}</div>;})}</div>
      :<div style={{fontSize:12,color:T.dim,marginBottom:12}}>No unit on either side is far ahead of the one it faces: close across the board.</div>}
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,280px),1fr))",gap:"6px 18px"}}><Block att="away"/><Block att="home"/></div>
    {R.duels.length>0&&<div style={{marginTop:12}}>{R.duels.map((d,i)=><StatBar key={i} label={`${d.label}${d.a.rankTxt?` · ${d.a.rankTxt.split(" of ")[0]} vs ${d.h.rankTxt.split(" of ")[0]}`:""}`} valA={d.a.v} valB={d.h.v} colorA={AWAY_C} colorB={HOME_C} fmtA={d.a.val} fmtB={d.h.val}/>)}</div>}
    <div style={{marginTop:6,paddingTop:10,borderTop:`1px solid ${T.line}`}}>
      <div style={{fontFamily:F.d,fontSize:11,letterSpacing:1.5,color:T.chrome,marginBottom:8}}>STYLES & SCHEMES</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,260px),1fr))",gap:8}}><Ident side="away"/><Ident side="home"/></div>
      {R.schemes.length>0&&<div style={{marginTop:10}}>
        <div style={{fontFamily:F.d,fontSize:11,letterSpacing:1.5,color:T.chrome,marginBottom:6}}>STYLE AGAINST SCHEME</div>
        {R.schemes.map((x,i)=><div key={i} style={{fontSize:12,color:T.ink,lineHeight:1.55,padding:"6px 10px",marginBottom:5,borderLeft:`3px solid ${col(x.side)}`,background:"rgba(14,4,26,.5)"}}>{x.txt}</div>)}
      </div>}
    </div>
    <div style={{fontSize:10,color:T.faint,marginTop:10,lineHeight:1.5}}>Edge = how far apart the two units rank in the league.{R.box&&(sport!=="NFL"&&sport!=="CFB"&&sport!=="NHL"&&sport!=="MLB")?` "Allowed" numbers come from every box score on file since ${new Date(R.box.since+"T12:00Z").toLocaleDateString("en-US",{month:"short",day:"numeric"})} (${R.nm.away} ${R.nA.away} games, ${R.nm.home} ${R.nA.home}).`:""} Display only: the engine's prices are unchanged.</div>
  </Panel>;
}
// ROSTERS: each team's units (offense / defense / special teams, starters and rotation; lines and pairs; lineup,
// rotation and bullpen...), every player rated from his season, a rating per unit and the roster's power rating.
function RosterUnit({u,col,live}){
  const starters=u.players.filter(p=>p.role!=="rotation").length,rot=u.players.length-starters;
  return <div style={{marginTop:12}}>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",gap:8,paddingBottom:4,borderBottom:`1px solid ${col}55`}}>
      <span style={{fontFamily:F.d,fontSize:10,letterSpacing:1.5,color:col}}>{u.label}<span style={{color:T.faint,letterSpacing:0}}> · {starters&&rot?`${starters} + ${rot} rotation`:u.players.length}</span></span>
      <span style={{fontFamily:F.d,fontSize:15,fontWeight:700,color:col,textShadow:`0 0 8px ${col}66`}}>{u.rating!=null?u.rating.toFixed(1):"—"}</span>
    </div>
    {u.players.map((p,j)=>{const ln=live?.get(String(p.id));return <div key={p.id+"-"+j} style={{display:"grid",gridTemplateColumns:"44px minmax(0,1fr) auto",gap:8,alignItems:"center",padding:"5px 0",borderBottom:`1px solid ${T.line}`,opacity:p.role==="rotation"?.78:1}}>
      <span style={{fontSize:10,color:T.dim,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{p.pos}</span>
      <div style={{minWidth:0}}>
        <div style={{fontSize:12.5,color:T.ink,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{p.name}{p.role==="rotation"&&<span style={{fontSize:9,color:T.faint,marginLeft:6,letterSpacing:1}}>ROT</span>}</div>
        {(ln||p.why||p.note)&&<div style={{fontSize:10,color:ln?NEON.green:T.faint,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{ln?`tonight: ${ln}`:[p.note,p.why].filter(Boolean).join(" · ")}</div>}
      </div>
      <span style={{fontFamily:F.d,fontSize:13,fontWeight:700,color:p.rating!=null?col:T.faint,minWidth:24,textAlign:"right"}}>{p.rating??"—"}</span>
    </div>;})}
    {u.grade&&<div style={{fontSize:10,color:T.dim,marginTop:5,lineHeight:1.5}}><span style={{color:col}}>{u.grade.label} {u.grade.rating.toFixed(1)}</span> · graded from the team: {u.grade.why}</div>}
    {u.note&&<div style={{fontSize:10,color:T.faint,marginTop:4}}>{u.note}</div>}
  </div>;
}
function RosterTab({md,sport,AWAY_C,HOME_C,info,cfg,fallback}){
  const [R,setR]=useState({});
  useEffect(()=>{let on=true;setR({});for(const side of ["away","home"])loadRoster(md,side,sport).then(r=>on&&setR(x=>({...x,[side]:r||null}))).catch(()=>on&&setR(x=>({...x,[side]:null})));return()=>{on=false;};},[md,sport]);
  const sides=[["away",md.away,AWAY_C],["home",md.home,HOME_C]],A=R.away,H=R.home;
  const units=A&&H?A.units.filter(u=>H.units.some(v=>v.key===u.key)&&u.rating!=null&&H.units.find(v=>v.key===u.key).rating!=null):[];
  const src=r=>!r?"":r.source==="depth"?"ESPN depth chart":`last game's ${ROSTER_FAM[sport]==="soccer"?"squad":"box score"}${r.from?.date?` (${new Date(r.from.date).toLocaleDateString("en-US",{timeZone:"America/New_York",month:"short",day:"numeric"})}${r.from.name?`, ${r.from.name}`:""})`:""}`;
  const proj=sides.map(([,t])=>t.lineupInfo?.teamRating>0?`${t.abbr} ${t.lineupInfo.teamRating.toFixed(1)}${t.lineupInfo.edge!=null?` (${t.lineupInfo.edge>=1?"+":""}${((t.lineupInfo.edge-1)*100).toFixed(1)}%)`:""}`:"").filter(Boolean);
  return <div>
    {A?.power!=null&&H?.power!=null&&<Panel title="ROSTER POWER" right="every unit, season ratings">
      <div style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) auto minmax(0,1fr)",alignItems:"center",gap:10,marginBottom:12}}>
        <div><div style={{fontFamily:F.d,fontSize:28,fontWeight:700,color:AWAY_C,textShadow:`0 0 12px ${AWAY_C}77`}}>{A.power.toFixed(1)}</div><div style={{fontSize:10,color:T.dim}}>{md.away.abbr} roster</div></div>
        <div style={{fontSize:11,color:T.dim,textAlign:"center"}}>{Math.abs(A.power-H.power)<0.5?"even":`${A.power>H.power?md.away.abbr:md.home.abbr} +${Math.abs(A.power-H.power).toFixed(1)}`}</div>
        <div style={{textAlign:"right"}}><div style={{fontFamily:F.d,fontSize:28,fontWeight:700,color:HOME_C,textShadow:`0 0 12px ${HOME_C}77`}}>{H.power.toFixed(1)}</div><div style={{fontSize:10,color:T.dim}}>{md.home.abbr} roster</div></div>
      </div>
      {units.map(u=>{const v=H.units.find(x=>x.key===u.key);return <StatBar key={u.key} label={u.label.toLowerCase()} valA={u.rating} valB={v.rating} colorA={AWAY_C} colorB={HOME_C} fmtA={u.rating.toFixed(1)} fmtB={v.rating.toFixed(1)}/>;})}
      <div style={{fontSize:10,color:T.faint,lineHeight:1.5}}>Starters count fully, rotation players half. Display only: the projection still uses tonight's lineup rating{proj.length?` (${proj.join(", ")})`:""}, unchanged.</div>
    </Panel>}
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,300px),1fr))",gap:"0 12px"}}>
      {sides.map(([side,team,col])=>{const r=R[side],live=team.lineupInfo?.live?new Map(team.lineupInfo.players.filter(p=>p.line).map(p=>[String(p.id),p.line])):null;
        return <Panel key={side} color={col} title={`${team.abbr} · ROSTER`} right={team.coach}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-end",gap:10,flexWrap:"wrap"}}>
            <div><div style={{fontSize:10,color:T.dim,letterSpacing:1.5}}>POWER</div><div style={{fontFamily:F.d,fontSize:24,fontWeight:700,color:col,textShadow:`0 0 10px ${col}77`}}>{r?.power!=null?r.power.toFixed(1):r===undefined?"…":"—"}</div></div>
            <div style={{display:"flex",gap:14}}>{[[cfg.gLabel,team.gpg],[cfg.dLabel||"allowed",team.gaa]].filter(([,v])=>Number.isFinite(v)).map(([l,v])=><div key={l} style={{textAlign:"right"}}><div style={{fontSize:10,color:T.dim}}>{l}</div><div style={{fontFamily:F.d,fontSize:15,fontWeight:700,color:col}}>{v.toFixed(1)}</div></div>)}</div>
          </div>
          {r===undefined&&<div style={{fontSize:12,color:T.dim,padding:"14px 0"}}>Loading the depth chart and rating every player…</div>}
          {r&&r.units.map(u=><RosterUnit key={u.key} u={u} col={col} live={live}/>)}
          {r?.out?.length>0&&<div style={{fontSize:11,color:"#FF8095",marginTop:10,lineHeight:1.5}}>Out: {r.out.map(o=>`${o.name} (${o.pos}, ${o.status})`).join(" · ")}</div>}
          {r&&<div style={{fontSize:10,color:T.faint,marginTop:8}}>From the {src(r)}; {r.source==="depth"?"anyone listed Out, IR or Doubtful is skipped for the next man up":"switches to tonight's lineup when it's posted"}.</div>}
          {r===null&&fallback(team,col)}
        </Panel>;})}
    </div>
    {info.injuryNote&&<Panel title="INJURIES AND NEWS"><div style={{fontSize:12,color:T.dim,lineHeight:1.7}}>{info.injuryNote}</div></Panel>}
  </div>;
}
// The rundown, color-coded: a section about one team (how the algo rates it) wears that team's color; in the other
// sections each paragraph about one side gets that side's color bar, and every team name is lit in its own color.
const rdEsc = x => String(x).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const rdTokens = t => [t?.name, t?.abbr].filter(x => x && String(x).trim().length >= 2).map(String);
function rdSide(text, A, H) {
  const has = (t, at0) => rdTokens(t).some(k => at0 ? new RegExp(`^${rdEsc(k)}(?![A-Za-z])`).test(text) : new RegExp(`(?<![A-Za-z])${rdEsc(k)}(?![A-Za-z])`).test(text));
  const a = has(A), h = has(H);
  if (a !== h) return a ? "away" : "home";                 // only one team in it
  // both: a paragraph about one side's unit ("MIL offense vs BOS defense. ...") belongs to the side it opens with
  const unit = t => rdTokens(t).some(k => new RegExp(`^${rdEsc(k)} (offense|attack|lineup|defense|pitching)\\b`).test(text));
  return unit(A) ? "away" : unit(H) ? "home" : null;
}
function RdText({text,A,H,AC,HC}){
  const toks=[...rdTokens(A).map(k=>[k,AC]),...rdTokens(H).map(k=>[k,HC])].sort((x,y)=>y[0].length-x[0].length);
  if(!toks.length)return text;
  const re=new RegExp(`(?<![A-Za-z])(${toks.map(([k])=>rdEsc(k)).join("|")})(?![A-Za-z])`,"g"),out=[];let last=0,m,i=0;
  while((m=re.exec(text))){if(m.index>last)out.push(text.slice(last,m.index));const c=toks.find(([k])=>k===m[0])[1];out.push(<b key={i++} style={{color:c,fontWeight:700}}>{m[0]}</b>);last=m.index+m[0].length;}
  if(last<text.length)out.push(text.slice(last));
  return out;
}
function RundownSection({sc,A,H,AC,HC}){
  const side=sc.title.includes(A.name)?"away":sc.title.includes(H.name)?"home":null,col=side==="away"?AC:side==="home"?HC:T.chrome;
  const paras=String(sc.body||"").split(/\n\n+/).filter(Boolean);
  return <div style={{marginBottom:14,padding:"10px 12px",border:`1px solid ${side?col+"55":T.line}`,borderLeft:`3px solid ${col}`,background:side?`${col}12`:"rgba(14,4,26,.45)"}}>
    <div style={{fontFamily:F.d,fontSize:11,letterSpacing:1.5,color:col,marginBottom:6,textShadow:side?`0 0 10px ${col}55`:"none"}}>{sc.title}</div>
    {paras.map((p,i)=>{const ps=side?null:rdSide(p,A,H),pc=ps==="away"?AC:ps==="home"?HC:null;
      return <div key={i} style={{fontSize:13,color:T.ink,opacity:.9,lineHeight:1.75,marginTop:i?9:0,...(pc?{paddingLeft:9,borderLeft:`2px solid ${pc}`}:{})}}><RdText text={p} A={A} H={H} AC={AC} HC={HC}/></div>;})}
  </div>;
}
// EVERY SPORTSBOOK: each US book's moneyline, spread and total for this game (The Odds API), the consensus the engine
// reads, and the best price on each side
function BooksPanel({md,AWAY_C,HOME_C}){
  const B=md.books;if(!B||!B.list)return null;
  const A=md.away.abbr,H=md.home.abbr,fa=v=>v==null?"—":v>0?`+${v}`:String(v),fl=v=>v==null?"":v>0?`+${v}`:String(v);
  const rows=Object.entries(B.list).sort((x,y)=>String(x[1].title).localeCompare(String(y[1].title)));
  const best=B.best||{},isBest=(k,v)=>best[k]&&best[k].price===v;
  const cell=(v,k,col)=><span style={{fontFamily:F.m,fontSize:12,color:isBest(k,v)?NEON.green:col||T.ink,fontWeight:isBest(k,v)?700:400}}>{fa(v)}</span>;
  const c0=B.cons||{},c={...c0,awaySpread:best.line??c0.awaySpread,total:best.total??c0.total},fr=B.fair||{},pc1=x=>`${(x*100).toFixed(1)}%`;
  const SHARPK=new Set(B.sharp||[]);
  return <Panel title="EVERY SPORTSBOOK" right={`${B.n} books${B.at?` · ${new Date(B.at).toLocaleTimeString("en-US",{timeZone:"America/New_York",hour:"numeric",minute:"2-digit"})} ET`:""}`}>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,150px),1fr))",gap:8,marginBottom:12}}>
      {[["Moneyline",`${A} ${fa(c0.awayML)} · ${H} ${fa(c0.homeML)}${c0.drawML!=null?` · draw ${fa(c0.drawML)}`:""}`,best.awayML&&`best ${A} ${fa(best.awayML.price)} ${best.awayML.book} · ${H} ${fa(best.homeML?.price)} ${best.homeML?.book||""}`],
        ["Spread",c0.awaySpread!=null?`${A} ${fl(c0.awaySpread)} (${fa(c0.awaySpreadOdds)})`:"—",best.awaySpread&&`best ${A} ${fa(best.awaySpread.price)} ${best.awaySpread.book} · ${H} ${fa(best.homeSpread?.price)} ${best.homeSpread?.book||""}`],
        ["Total",c0.total!=null?`${c0.total} (o ${fa(c0.overOdds)} / u ${fa(c0.underOdds)})`:"—",best.over&&`best over ${fa(best.over.price)} ${best.over.book} · under ${fa(best.under?.price)} ${best.under?.book||""}`]].map(([l,v,b])=>
        <div key={l} style={{padding:"8px 10px",border:`1px solid ${T.line}`,background:"rgba(14,4,26,.5)",minWidth:0}}>
          <div style={{fontSize:10,color:T.dim,letterSpacing:1.5}}>{l.toUpperCase()} · CONSENSUS</div>
          <div style={{fontFamily:F.m,fontSize:13,color:T.ink,marginTop:2}}>{v}</div>
          {b&&<div style={{fontSize:10,color:NEON.green,marginTop:3,lineHeight:1.4}}>{b}</div>}
        </div>)}
    </div>
    {fr.ml&&<div style={{fontSize:12,color:T.ink,marginBottom:10,lineHeight:1.6}}><span style={{color:T.dim}}>FAIR (margin out, sharp books weighted most): </span>
      {A} {pc1(fr.ml.away)} · {H} {pc1(fr.ml.home)}{fr.ml.draw!=null?` · draw ${pc1(fr.ml.draw)}`:""}{fr.sp?` · line ${A} ${fl(fr.sp.line)}`:""}{fr.tot?` · total ${fr.tot.line}`:""} <span style={{color:T.faint}}>({fr.ml.src})</span></div>}
    {B.skipped?.length>0&&<div style={{fontSize:11,color:T.dim,marginBottom:10,lineHeight:1.6,padding:"7px 9px",borderLeft:`3px solid ${NEON.gold}`,background:"rgba(14,4,26,.5)"}}>
      <b style={{fontFamily:F.d,fontSize:9.5,letterSpacing:1.5,color:NEON.gold}}>PASSED OVER</b> <span>prices the engine doesn't trust, so the best price is the next book's:</span>
      {B.skipped.slice(0,8).map((x,i)=><div key={i} style={{overflowWrap:"anywhere"}}>{x.book} {x.market==="ml"?`${x.side==="away"?A:x.side==="home"?H:"draw"} ML`:x.market==="sp"?`${x.side==="away"?A:H} spread`:x.side} {fa(x.price)}: {x.why}</div>)}
    </div>}
    {B.stale&&<div style={{fontSize:11,color:NEON.gold,marginBottom:10}}>These prices are more than 45 minutes old, so the engine isn't using them (it keeps ESPN's line). They refresh as often as the Odds API plan allows.</div>}
    <div style={{overflowX:"auto"}}>
      <table style={{width:"100%",borderCollapse:"collapse",minWidth:460}}>
        <thead><tr style={{fontSize:10,color:T.dim,textAlign:"left"}}>
          <th style={{padding:"4px 6px",fontWeight:400}}>BOOK</th><th style={{padding:"4px 6px",fontWeight:400,color:AWAY_C}}>{A} ML</th><th style={{padding:"4px 6px",fontWeight:400,color:HOME_C}}>{H} ML</th>
          <th style={{padding:"4px 6px",fontWeight:400}}>SPREAD ({A})</th><th style={{padding:"4px 6px",fontWeight:400}}>TOTAL</th></tr></thead>
        <tbody>{rows.map(([k,b])=><tr key={k} style={{borderTop:`1px solid ${T.line}`}}>
          <td style={{padding:"6px",fontSize:12,color:T.ink,whiteSpace:"nowrap"}}>{b.title}{SHARPK.has(k)&&<span style={{fontSize:9,color:NEON.teal,marginLeft:6,letterSpacing:1}}>SHARP</span>}</td>
          <td style={{padding:"6px"}}>{cell(b.ml?.away,"awayML",AWAY_C)}</td>
          <td style={{padding:"6px"}}>{cell(b.ml?.home,"homeML",HOME_C)}</td>
          <td style={{padding:"6px",whiteSpace:"nowrap"}}>{b.sp?<><span style={{fontFamily:F.m,fontSize:12,color:T.ink}}>{fl(b.sp.away[0])} </span>{b.sp.away[0]===c.awaySpread?cell(b.sp.away[1],"awaySpread"):<span style={{fontFamily:F.m,fontSize:12,color:T.dim}}>{fa(b.sp.away[1])}</span>}</>:"—"}</td>
          <td style={{padding:"6px",whiteSpace:"nowrap"}}>{b.tot?<span style={{fontFamily:F.m,fontSize:12,color:T.ink}}>{b.tot.line} <span style={{color:b.tot.line===c.total&&isBest("over",b.tot.over)?NEON.green:T.dim}}>o{fa(b.tot.over)}</span> <span style={{color:b.tot.line===c.total&&isBest("under",b.tot.under)?NEON.green:T.dim}}>u{fa(b.tot.under)}</span></span>:"—"}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <div style={{fontSize:10,color:T.faint,marginTop:8,lineHeight:1.5}}>Green = the best price on that side (among books updated in the last 45 minutes). The engine's fair chance comes from the books (sharp books weighted most) and every pick is priced at the best book. Kalshi's prices are shown so you can bet and tail there; they never decide a pick.</div>
  </Panel>;
}
function SimScreen({matchData,simResult,sport,isNeutral,onReset,onBack,lineupNote}){
  const [activeTab,setActiveTab]=useState("overview");
  const [rd,setRd]=useState(null),[rdErr,setRdErr]=useState(null),[rdStatus,setRdStatus]=useState("");
  const rdStarted=useRef(false);
  const signals=computeSignals(matchData,simResult,sport);
  const mini=useMemo(()=>{try{return miniRundown(matchData,simResult,sport);}catch(_){return [];}},[matchData,simResult,sport]);
  const [muFile,setMuFile]=useState(()=>MU_FILES[sport]||null);
  useEffect(()=>{let on=true;loadMatchups(sport).then(f=>on&&setMuFile(f)).catch(()=>{});return()=>{on=false;};},[sport]);
  const mu=useMemo(()=>muReport(matchData,sport,muFile),[matchData,sport,muFile]);
  const loadRundown=()=>{
    setRd(null);setRdErr(null);setRdStatus("");
    fetchRundown(matchData,simResult,signals,sport,r=>setRdStatus(`API busy or rate limited. Retrying in ${Math.round(r.waitMs/1000)}s (${r.attempt}/${r.retries})`))
      .then(setRd).catch(e=>setRdErr(e.message||"Rundown failed"));
  };
  // The rundown is built the first time the tab is opened.
  useEffect(()=>{if(activeTab!=="rundown"||rdStarted.current)return;rdStarted.current=true;loadRundown();},[activeTab]);
  const cfg=SPORT_CFG[sport],away=matchData.away,home=matchData.home,info=matchData.matchInfo,sim=simResult;
  const {A:AWAY_C,H:HOME_C}=useMemo(()=>teamColors(away,home),[away,home]);
  const sides=[[away,AWAY_C],[home,HOME_C]];
  const awayStr=skaterStrength(away),homeStr=skaterStrength(home);
  const confC={HIGH:"#FFFFFF",MODERATE:T.chrome,LEAN:T.dim}[sim.confidence];
  const favC=sim.homeWin>sim.awayWin?HOME_C:AWAY_C;
  const pct=n=>`${n>0?"+":""}${((n-1)*100).toFixed(1)}%`;
  const chip=(l,v,c=T.ink)=><div key={l} style={{fontSize:11,border:`1px solid ${T.line}`,padding:"4px 9px",color:c}}><span style={{color:T.dim}}>{l} </span>{v}</div>;
  const Team=({t,c,al,banner})=><div style={{textAlign:al}}>
    <div style={{fontFamily:F.d,fontWeight:900,fontSize:"clamp(30px,8vw,46px)",color:c,textShadow:`0 0 18px ${c}99`,lineHeight:1}}>{t.abbr}</div>
    <div style={{fontSize:11,color:T.dim,marginTop:5}}>{t.name}</div>
    <div style={{fontSize:13,color:c,marginTop:2}}>{t.record}</div>
    <div style={{fontSize:10,color:T.faint,marginTop:3}}>{t.goalie.role} {t.goalie.name}{starterStat(t,sport)?` · ${starterStat(t,sport)}`:""}</div>
    {banner&&<div style={{fontSize:11,color:c,marginTop:3}}>{banner}</div>}
  </div>;
  const TABS=["overview","betting","rundown","factors","rosters","scorelines"];
  const noteEl=lineupNote?<div style={{marginTop:10,padding:"8px 12px",border:`1px solid ${NEON.green}66`,background:"rgba(43,255,136,.08)",fontSize:12,color:NEON.green}}>{lineupNote}</div>:null;

  return <Shell status="simulation complete">
    {/* HEADER */}
    <Panel color={favC} style={{marginTop:16}}>
      <div style={{textAlign:"center",fontSize:11,color:T.dim,marginBottom:12}}>{[info.league,info.game,info.venue,info.time].filter(Boolean).join(" · ")}</div>
      {matchData.live&&<div style={{textAlign:"center",fontSize:12,color:NEON.red,marginTop:-6,marginBottom:12,fontFamily:F.d,letterSpacing:1}}>● LIVE · {matchData.live.label} · {matchData.away.abbr} {matchData.live.as} – {matchData.home.abbr} {matchData.live.hs} · simulating the {Math.round(matchData.live.rem*100)}% that's left</div>}
      {info.seriesContext&&<div style={{textAlign:"center",fontSize:11,color:T.chrome,marginBottom:10}}>{info.seriesContext}</div>}
      <div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",alignItems:"center",gap:12}}>
        <Team t={away} c={AWAY_C} al="right" banner={info.bannerAway}/>
        <div style={{position:"relative",width:64,height:64}}>
          <svg width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="none" stroke={T.line} strokeWidth="2"/><circle cx="32" cy="32" r="28" fill="none" stroke={T.chrome} strokeWidth="2" strokeDasharray="30 146" style={{transformOrigin:"32px 32px",animation:"spin 6s linear infinite"}}/><circle cx="32" cy="32" r="20" fill="none" stroke={T.chrome} strokeOpacity=".4" strokeDasharray="3 5"/></svg>
          <div style={{position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center",fontFamily:F.d,fontSize:15,color:T.chrome}}>{isNeutral?"N":"@"}</div>
        </div>
        <Team t={home} c={HOME_C} al="left" banner={info.bannerHome}/>
      </div>
      <div style={{display:"flex",height:6,marginTop:16,WebkitMaskImage:SEG,maskImage:SEG}}>
        <div style={{width:`${sim.awayWin}%`,background:AWAY_C,boxShadow:`0 0 10px ${AWAY_C}`,transition:"width 1.4s"}}/>{cfg.hasDraw&&<div style={{width:`${sim.drawPct}%`,background:T.dim,transition:"width 1.4s"}}/>}<div style={{flex:1,background:HOME_C,boxShadow:`0 0 10px ${HOME_C}`}}/>
      </div>
      <div style={{display:"flex",gap:8,justifyContent:"center",flexWrap:"wrap",marginTop:14}}>
        {chip("confidence",sim.confidence,confC)}{chip("xTotal",`${(sim.avgHome+sim.avgAway).toFixed(1)} ${cfg.unit}`)}{chip("factors",`${sim.factors.display.length}`)}
        {onBack&&<button onClick={onBack} style={{fontSize:11,color:"#2BFF88",border:"1px solid #2BFF8899",padding:"4px 10px",background:"none",cursor:"pointer"}}>◂ back to slate</button>}
        <button onClick={onReset} style={{fontSize:11,color:T.chrome,border:`1px solid ${T.chrome}66`,padding:"4px 10px",background:"none",cursor:"pointer"}}>new matchup</button>
      </div>
    </Panel>

    {/* TABS */}
    <nav className="bb-tabs" style={{display:"grid",marginTop:14,border:`1px solid ${T.line}`,background:T.panel}}>
      {TABS.map(t=><button key={t} onClick={()=>setActiveTab(t)} style={{minWidth:0,padding:"12px 6px",border:"none",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",borderBottom:`2px solid ${activeTab===t?T.chrome:"transparent"}`,background:activeTab===t?"rgba(143,0,255,0.18)":"none",color:activeTab===t?"#fff":T.dim,fontFamily:F.d,fontSize:11,letterSpacing:1,cursor:"pointer"}}>{t}</button>)}
    </nav>

    {/* OVERVIEW */}
    {noteEl}
    {activeTab==="overview"&&<div>
      <Panel title="MATCHUP CONTEXT">
        <div style={{fontSize:13,color:T.dim,lineHeight:1.8}}>
          <div><b style={{color:HOME_C}}>{home.abbr}</b> {info.homeContext}</div>
          <div style={{marginTop:6}}><b style={{color:AWAY_C}}>{away.abbr}</b> {info.awayContext}</div>
        </div>
      </Panel>
      <MatchupsPanel R={mu} sport={sport} AWAY_C={AWAY_C} HOME_C={HOME_C}/>
      <Panel title="WIN PROBABILITY" right="10,000 simulations">
        <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:6,alignItems:"center"}}>
          <Ring pct={sim.awayWin} color={AWAY_C} label={away.abbr}/>
          <Ring pct={cfg.hasDraw?sim.drawPct:sim.extraPct} color={T.dim} label={cfg.hasDraw?"draw":cfg.otLabel} size={92}/>
          <Ring pct={sim.homeWin} color={HOME_C} label={home.abbr}/>
        </div>
      </Panel>
      <Panel title={`EXPECTED ${cfg.unitFull.toUpperCase()}`}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{textAlign:"center"}}><div style={{fontFamily:F.d,fontSize:30,fontWeight:700,color:AWAY_C,textShadow:`0 0 12px ${AWAY_C}77`}}>{sim.avgAway.toFixed(2)}</div><div style={{fontSize:11,color:T.dim}}>{away.abbr} x{cfg.unit}</div></div>
          <div style={{textAlign:"center"}}><div style={{fontSize:11,color:T.dim}}>projected margin</div><div style={{fontFamily:F.d,fontSize:15,color:favC}}>{sim.avgHome>=sim.avgAway?home.abbr:away.abbr} -{Math.abs(sim.avgHome-sim.avgAway).toFixed(1)}</div><div style={{fontSize:11,color:T.faint}}>xTotal {(sim.avgHome+sim.avgAway).toFixed(1)}</div></div>
          <div style={{textAlign:"center"}}><div style={{fontFamily:F.d,fontSize:30,fontWeight:700,color:HOME_C,textShadow:`0 0 12px ${HOME_C}77`}}>{sim.avgHome.toFixed(2)}</div><div style={{fontSize:11,color:T.dim}}>{home.abbr} x{cfg.unit}</div></div>
        </div>
        <MarketLines md={matchData} sim={sim} sport={sport} A={away} H={home} AWAY_C={AWAY_C} HOME_C={HOME_C}/>
      </Panel>
      <Panel title="TEAM COMPARISON" right={<span><span style={{color:AWAY_C}}>■ {away.abbr}</span>  <span style={{color:HOME_C}}>■ {home.abbr}</span></span>}>
        {away.skaters?.length>0&&home.skaters?.length>0&&<><StatBar label="avg skater rating" valA={awayStr.avg} valB={homeStr.avg} colorA={AWAY_C} colorB={HOME_C} fmtA={awayStr.avg.toFixed(1)} fmtB={homeStr.avg.toFixed(1)}/>
        <StatBar label="top-3 stars" valA={awayStr.topAvg} valB={homeStr.topAvg} colorA={AWAY_C} colorB={HOME_C} fmtA={awayStr.topAvg.toFixed(1)} fmtB={homeStr.topAvg.toFixed(1)}/></>}
        {away.has.gpg&&home.has.gpg&&<StatBar label={cfg.gLabel} valA={away.gpg} valB={home.gpg} colorA={AWAY_C} colorB={HOME_C} fmtA={away.gpg.toFixed(1)} fmtB={home.gpg.toFixed(1)}/>}
        {away.has.gaa&&home.has.gaa&&<StatBar label={`${cfg.dLabel} (lower is better)`} valA={away.gaa} valB={home.gaa} colorA={AWAY_C} colorB={HOME_C} fmtA={away.gaa.toFixed(2)} fmtB={home.gaa.toFixed(2)} lowerIsBetter/>}
        {away.lineupInfo?.teamRating>0&&home.lineupInfo?.teamRating>0&&<StatBar label="lineup team rating" valA={away.lineupInfo.teamRating} valB={home.lineupInfo.teamRating} colorA={AWAY_C} colorB={HOME_C} fmtA={away.lineupInfo.teamRating.toFixed(1)} fmtB={home.lineupInfo.teamRating.toFixed(1)}/>}
        <StatBar label="algo scoring index (100 = league)" valA={sim.plan.parts.away.off.r*100} valB={sim.plan.parts.home.off.r*100} colorA={AWAY_C} colorB={HOME_C} fmtA={(sim.plan.parts.away.off.r*100).toFixed(0)} fmtB={(sim.plan.parts.home.off.r*100).toFixed(0)}/>
        <StatBar label="algo defense index (lower is better)" valA={sim.plan.parts.away.def.r*100} valB={sim.plan.parts.home.def.r*100} colorA={AWAY_C} colorB={HOME_C} fmtA={(sim.plan.parts.away.def.r*100).toFixed(0)} fmtB={(sim.plan.parts.home.def.r*100).toFixed(0)} lowerIsBetter/>
      </Panel>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(240px,1fr))",gap:"0 12px"}}>
        {sides.map(([team,col],i)=>{
          const gk=team.goalie,pp=sim.plan.parts[team===home?"home":"away"],q=gkQuality(team,sport,pp.sp),tiles=gkTiles(team,sport);
          if(pp.sp!=null)tiles.push([`${pp.sp>=1?"+":""}${((pp.sp-1)*100).toFixed(0)}%`,"algo vs lg"]);
          return <Panel key={i} color={col} title={`${team.abbr} ${cfg.gkLabel}`} right={q}>
            <div style={{fontFamily:F.d,fontSize:15,color:col,textShadow:`0 0 10px ${col}66`}}>{gk.name}</div>
            <div style={{fontSize:11,color:T.dim,marginTop:2}}>{gk.role}</div>
            <div style={{display:"flex",gap:18,marginTop:10}}>
              {tiles.length===0&&<div style={{fontSize:11,color:T.dim}}>no stats found, league average used</div>}
              {tiles.map(([v,l])=><div key={l}><div style={{fontFamily:F.d,fontSize:18,fontWeight:700,color:col}}>{v}</div><div style={{fontSize:10,color:T.dim}}>{l}</div></div>)}
            </div>
            <div style={{fontSize:11,color:T.dim,marginTop:10,lineHeight:1.5}}>{gk.note}</div>
          </Panel>;
        })}
      </div>
      <Panel title="MODEL PREDICTION" right={<span style={{color:confC}}>{sim.confidence} confidence</span>} color={favC}>
        <div style={{fontSize:13,color:T.ink,lineHeight:1.8}}>{mini.map((x,i)=><p key={i} style={{margin:i?"8px 0 0":0}}>{x}</p>)}</div>
        <div style={{fontSize:10,color:T.faint,marginTop:10}}>The full walkthrough is on the rundown tab.</div>
      </Panel>
      <Panel title="MOST LIKELY FINAL SCORE">
        <div style={{textAlign:"center"}}>
          <div style={{fontFamily:F.d,fontSize:20,color:"#fff",letterSpacing:3,textShadow:"0 0 14px rgba(143,0,255,0.9)"}}>{sim.topSL[0]?.score}</div>
          <div style={{fontSize:12,color:T.dim,marginTop:5}}>occurs in {sim.topSL[0]?.pct.toFixed(1)}% of 10,000 simulations</div>
        </div>
      </Panel>
    </div>}

    {activeTab==="betting"&&<><PublicBetting md={matchData} signals={signals} AWAY_C={AWAY_C} HOME_C={HOME_C}/><BooksPanel md={matchData} AWAY_C={AWAY_C} HOME_C={HOME_C}/></>}

    {/* RUNDOWN */}
    {activeTab==="rundown"&&<Panel title="GAME RUNDOWN">
      {!rd&&!rdErr&&<div style={{textAlign:"center",padding:"26px 0"}}>
        <svg width="56" height="56" viewBox="0 0 56 56"><circle cx="28" cy="28" r="22" fill="none" stroke={T.chrome} strokeWidth="2" strokeDasharray="40 100" style={{transformOrigin:"28px 28px",animation:"spin 1.1s linear infinite"}}/><circle cx="28" cy="28" r="14" fill="none" stroke={T.chrome} strokeOpacity=".5" strokeDasharray="3 5" style={{transformOrigin:"28px 28px",animation:"spin 4s linear infinite reverse"}}/></svg>
        <div style={{fontSize:12,color:T.dim,marginTop:10}}>{rdStatus||"Writing rundown…"}</div>
      </div>}
      {rdErr&&<div style={{padding:"10px 12px",border:"1px solid #FF335566",background:"rgba(255,51,85,.08)",fontSize:12,color:"#FF8095"}}>{rdErr}<div style={{marginTop:8}}><button onClick={loadRundown} style={{padding:"5px 12px",border:"1px solid #FF335599",background:"none",color:"#FF8095",fontSize:12,cursor:"pointer"}}>Retry rundown</button></div></div>}
      {rd&&<>
        <div style={{fontFamily:F.d,fontSize:17,fontWeight:700,color:"#fff",lineHeight:1.4,marginBottom:16,textShadow:"0 0 14px rgba(143,0,255,0.63)"}}>{rd.headline}</div>
        {(rd.sections||[]).map((sc,i)=><RundownSection key={i} sc={sc} A={away} H={home} AC={AWAY_C} HC={HOME_C}/>)}
        {rd.honestRead&&<div style={{padding:"12px 14px",background:"rgba(143,0,255,0.11)",border:`1px solid ${T.line}`,borderLeft:`3px solid ${confC}`}}>
          <div style={{fontFamily:F.d,fontSize:11,letterSpacing:1.5,color:confC,marginBottom:6}}>The honest read</div>
          <div style={{fontSize:13,color:T.ink,lineHeight:1.8}}>{rd.honestRead}</div></div>}
        <div style={{fontSize:10,color:T.faint,marginTop:12}}>Written from the sourced data and simulation output only.</div>
      </>}
    </Panel>}

    {/* FACTORS */}
    {activeTab==="factors"&&<div>
      <Panel title="SHARP FACTOR ANALYSIS">
        <div style={{display:"flex",gap:10}}>
          {[[away.abbr,sim.factors.awayMult,AWAY_C],[home.abbr,sim.factors.homeMult,HOME_C]].map(([l,m,c])=>
            <div key={l} style={{flex:1,textAlign:"center",padding:"10px 6px",border:`1px solid ${c}55`,background:`${c}0F`}}>
              <div style={{fontFamily:F.d,fontSize:20,fontWeight:700,color:c,textShadow:`0 0 12px ${c}77`}}>{pct(m)}</div>
              <div style={{fontSize:11,color:T.dim,marginTop:3}}>{l} net adjustment</div>
            </div>)}
        </div>
      </Panel>
      {sim.factors.display.length===0&&<div style={{fontSize:12,color:T.dim,textAlign:"center",padding:"24px 0"}}>No significant edge factors detected for this matchup.</div>}
      <div style={{marginTop:14}}>
        {sim.factors.display.map((f,i)=><FactorRow key={i} factor={f} awayColor={AWAY_C} homeColor={HOME_C} awayAbbr={away.abbr} homeAbbr={home.abbr}/>)}
      </div>
      <div style={{fontSize:11,color:T.faint,lineHeight:1.7,marginTop:10}}>Each factor multiplies a team's expected score before Poisson sampling, and factors compound. A team with +8% rest, +3% sharp money and +4% revenge sees about 15% more expected output than the base model.</div>
    </div>}

    {/* ROSTERS */}
    {activeTab==="rosters"&&<RosterTab md={matchData} sport={sport} AWAY_C={AWAY_C} HOME_C={HOME_C} info={info} cfg={cfg} fallback={(team,col)=><div style={{marginTop:8}}>
      <LineupBlock team={team} col={col} sport={sport}/>
      {(team.skaters||[]).map((p,j)=><SkaterRow key={j} player={p} color={col} sport={sport}/>)}
      {!(team.skaters||[]).length&&!team.lineupInfo&&<div style={{fontSize:11,color:T.dim,lineHeight:1.6}}>No depth chart or recent box score on the routes for this team, so the algo rates it from its scoring and every past season instead.</div>}
      <TeamRating team={team} col={col}/>
    </div>}/>}

    {/* SCORELINES */}
    {activeTab==="scorelines"&&<div>
      <Panel title="TOP 8 SCORELINES">
        {sim.topSL.map(({score,pct:p},i)=>{
          const m=score.match(/(\w+) (\d+)–(\d+) (\w+)/),aS=m?parseInt(m[2]):0,hS=m?parseInt(m[3]):0;
          const col=hS>aS?HOME_C:aS>hS?AWAY_C:T.dim,wL=hS>aS?home.abbr:aS>hS?away.abbr:cfg.hasDraw?"D":cfg.otLabel;
          return <div key={score} style={{display:"flex",alignItems:"center",gap:10,padding:"9px 0",borderBottom:`1px solid ${T.line}`}}>
            <div style={{width:22,fontSize:11,color:T.faint}}>#{i+1}</div>
            <div style={{width:150,fontFamily:F.d,fontSize:12,fontWeight:700,color:col}}>{score}</div>
            <div style={{flex:1,height:4,background:"rgba(143,0,255,0.18)"}}><div style={{height:"100%",width:`${(p/sim.topSL[0].pct)*100}%`,background:col,boxShadow:`0 0 8px ${col}`}}/></div>
            <div style={{width:44,textAlign:"right",fontSize:12,color:col}}>{p.toFixed(1)}%</div>
            <div style={{width:30,fontSize:10,color:T.dim,textAlign:"center"}}>{wL}</div>
          </div>;
        })}
      </Panel>
      <Panel title={`SCORE DISTRIBUTION (0–7)`} right={<span><span style={{color:HOME_C}}>■ {home.abbr}</span>  <span style={{color:AWAY_C}}>■ {away.abbr}</span></span>}>
        {[0,1,2,3,4,5,6,7].map(n=><div key={n} style={{display:"flex",alignItems:"center",gap:10,marginBottom:8}}>
          <div style={{width:12,fontSize:11,color:T.dim}}>{n}</div>
          <div style={{flex:1,display:"flex",gap:3,height:8}}>
            <div style={{flex:1,display:"flex",justifyContent:"flex-end"}}><div style={{width:`${(sim.scoreDist.home[n]/Math.max(...sim.scoreDist.home.slice(0,8)))*100}%`,height:8,background:HOME_C,boxShadow:`0 0 8px ${HOME_C}88`}}/></div>
            <div style={{width:1,background:T.line}}/>
            <div style={{flex:1}}><div style={{width:`${(sim.scoreDist.away[n]/Math.max(...sim.scoreDist.away.slice(0,8)))*100}%`,height:8,background:AWAY_C,boxShadow:`0 0 8px ${AWAY_C}88`}}/></div>
          </div>
          <div style={{display:"flex",gap:8,fontSize:11,width:84}}><span style={{color:HOME_C}}>{sim.scoreDist.home[n].toFixed(0)}%</span><span style={{color:AWAY_C}}>{sim.scoreDist.away[n].toFixed(0)}%</span></div>
        </div>)}
      </Panel>
    </div>}
  </Shell>;
}


// ─── TENNIS + MMA SCREENS ────────────────────────────────────────────────────
const pct1 = p => `${(p * 100).toFixed(1)}%`;
function FitNote({ fit, sport }) {
  if (!fit) return <div style={{ fontSize: 11, color: T.dim, lineHeight: 1.7 }}>Ratings not built yet: the data job builds them from every {sport === "Tennis" ? "match" : "fight"} on record on its first run.</div>;
  const t = fit.test;
  return <div style={{ fontSize: 11, color: T.dim, lineHeight: 1.7 }}>
    Elo from {fit.matches.toLocaleString()} {sport === "Tennis" ? "matches" : "fights"} on record.{t ? ` Tested on the latest ${t.n.toLocaleString()} the fit never saw: picked the winner ${(t.acc * 100).toFixed(1)}% of the time (Brier ${t.brier.toFixed(3)}).` : ""} No odds on these routes, so these are model picks, not priced bets.
  </div>;
}
function IndivCard({ m, sport, big, onSim }) {
  const a = m.a, b = m.b, fav = m.fav === "a" ? a : b, pf = m.fav === "a" ? m.pA : 1 - m.pA;
  const info = (p, r) => `Elo ${Math.round(r.r)} · ${r.n} ${sport === "Tennis" ? "matches" : "fights"} on file${r.last ? ` · last ${r.last.slice(0, 10)}` : ""}${p.rec ? ` · ${p.rec}` : ""}`;
  return <div style={{ border: `1px solid ${m.known ? T.chrome : T.line}`, padding: big ? "14px 14px" : "11px 12px", background: "rgba(14,4,26,.6)" }}>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", fontSize: 11, color: T.dim }}>
      <span>{m.rank ? `#${m.rank} · ` : ""}{m.event}{m.round ? ` · ${m.round}` : ""}{m.weight ? ` · ${m.weight}` : ""}</span>
      <span>{m.date && m.state === "pre" && m.rank ? new Date(m.date).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" }) + " ET" : ""}</span>
    </div>
    <div style={{ fontFamily: F.d, fontSize: big ? 22 : 15, color: "#fff", marginTop: 6 }}>▶ {fav.name} <span style={{ color: m.known ? "#39FF88" : T.dim }}>{pct1(pf)}</span></div>
    <div style={{ fontSize: 12, color: T.ink, marginTop: 4 }}>{a.name} {pct1(m.pA)} · {b.name} {pct1(1 - m.pA)}{sport === "Tennis" ? ` · best of ${m.bo}` : ` · ${m.rounds || 3} rounds`}</div>
    {sport === "Tennis" && m.scores && <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
      {m.scores.map(([sc, p]) => <span key={sc} style={{ fontSize: 11, padding: "3px 7px", border: `1px solid ${T.line}`, color: T.ink }}>{sc} {pct1(p)}</span>)}</div>}
    <div style={{ fontSize: 11, color: T.dim, marginTop: 8, lineHeight: 1.6 }}>{a.name}: {info(a, m.ra)}<br />{b.name}: {info(b, m.rb)}</div>
    {m.v7 && (() => { const V = m.v7, p = V.pick, c = V.status === "bet" ? NEON.green : V.practice ? NEON.teal : T.faint;
      return <div style={{ marginTop: 8, padding: "7px 9px", borderLeft: `3px solid ${c}`, background: "rgba(14,4,26,.5)", fontSize: 11.5, color: T.ink, lineHeight: 1.5, overflowWrap: "anywhere" }}>
        <b style={{ fontFamily: F.d, fontSize: 10, letterSpacing: 1.2, color: c }}>{V.status === "bet" ? `PICK · ${V.grade}` : V.practice ? "PRACTICE" : V.bets.length ? "PASS" : "NO BOOK PRICE"}</b>{" "}
        {p ? <>{p.label}{p.mev != null ? ` · gap ${p.mev >= 0 ? "+" : ""}${(p.mev * 100).toFixed(1)}% vs the books' fair ${pct1(p.fair)}${p.fairN ? ` (${p.fairN} books)` : ""}` : ""}{V.status === "bet" && p.stake ? ` · ${p.stake}u` : ""}</> : V.gate}
        {p?.bar && V.status !== "bet" && <div style={{ fontSize: 10.5, color: T.dim, marginTop: 2 }}>{p.bar}</div>}
      </div>; })()}
    {!m.known && <div style={{ fontSize: 11, color: "#FFB3C0", marginTop: 6 }}>Not enough {sport === "Tennis" ? "matches" : "fights"} on file for one side: shown, but never picked as the best.</div>}
    {onSim && <button onClick={() => onSim(m)} style={{ ...btnStyle(), marginTop: 10, width: "100%" }}>SIMULATE ▸</button>}
  </div>;
}
function IndivSlateScreen({ res, best, onBack, onRefresh, onToggle, refreshing, onSim }) {
  const sp = res.sport, cfg = SPORT_CFG[sp];
  return <Shell status={best ? "best of slate" : "slate ready"}>
    <Panel title={best ? "★ BEST OF SLATE" : `${cfg.label.toUpperCase()} SLATE`} right={`${res.list.length} ${sp === "Tennis" ? "matches" : "fights"}`}>
      <FitNote fit={res.fit} sport={sp} />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
        <button onClick={onBack} style={btnStyle()}>◂ BACK</button>
        <button onClick={onToggle} style={btnStyle()}>{best ? "▤ FULL SLATE" : "★ BEST OF SLATE"}</button>
        <button onClick={onRefresh} disabled={refreshing} style={btnStyle(!refreshing)}>{refreshing ? "REFRESHING…" : "↻ REFRESH"}</button>
      </div>
    </Panel>
    {best ? (res.best ? <IndivCard m={res.best} sport={sp} big onSim={onSim} /> : <Panel title="NO PLAY"><div style={{ fontSize: 12, color: T.dim }}>{res.priced ? "No match clears the v7 bar: a 2%+ price gap over the books' fair price from enough fresh books, with the model not against it. Practice picks are on the full slate." : `No ${sp === "Tennis" ? "match" : "fight"} on the board has enough history on both sides to pick.`}</div></Panel>)
      : res.list.length ? <div style={{ display: "grid", gap: 10 }}>{res.list.slice(0, 80).map(m => <IndivCard key={m.id} m={m} sport={sp} onSim={onSim} />)}</div>
      : <Panel title="NOTHING SCHEDULED"><div style={{ fontSize: 12, color: T.dim }}>{sp === "Tennis" ? "No tennis matches left today or tomorrow." : "No UFC fights in the next 8 days."}</div></Panel>}
  </Shell>;
}
function TennisLivePanel({ m, L }) {
  const A = m.a.name, B = m.b.name, sur = n => String(n).split(" ").slice(-1)[0], pc = x => `${(x * 100).toFixed(1)}%`;
  const fav = L.p >= 0.5 ? A : B, st = L.st, need = L.bo === 5 ? 3 : 2;
  const where = st.sa === st.sb ? `Sets are level at ${st.sa}-${st.sb}` : `${sur(st.sa > st.sb ? A : B)} lead ${Math.max(st.sa, st.sb)} set${Math.max(st.sa, st.sb) === 1 ? "" : "s"} to ${Math.min(st.sa, st.sb)}`;
  const games = st.ga || st.gb ? `, and it's ${st.ga}-${st.gb} in the ${["1st", "2nd", "3rd", "4th", "5th"][st.sa + st.sb] || "next"} set${st.ga !== st.gb ? ` (${sur(st.ga > st.gb ? A : B)} ahead)` : ""}` : st.sa + st.sb ? ", with the next set about to start" : "";
  const move = L.p - L.pre;
  const big = (name, x, c) => <div style={{ minWidth: 0, textAlign: "center" }}>
    <div style={{ fontFamily: F.d, fontSize: "clamp(26px,8vw,38px)", fontWeight: 900, color: c, textShadow: `0 0 12px ${c}66` }}>{pc(x)}</div>
    <div style={{ fontSize: 12, color: T.ink, marginTop: 2, overflowWrap: "anywhere" }}>{name}</div>
  </div>;
  return <>
    <Panel title={L.over ? "FINAL" : "WIN PROBABILITY · NOW"} right={`best of ${L.bo}`} color={L.over ? NEON.green : NEON.red}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 10 }}>{big(A, L.p, AWAY_DEF)}{big(B, 1 - L.p, HOME_DEF)}</div>
      <div style={{ fontSize: 12, color: T.dim, textAlign: "center", marginTop: 10, lineHeight: 1.6 }}>Before the first point: {sur(A)} {pc(L.pre)}. {Math.abs(move) >= 0.005 ? `${sur(move > 0 ? A : B)} up ${(Math.abs(move) * 100).toFixed(1)} points since.` : "About where it started."}</div>
    </Panel>
    {!L.over && <Panel title="FROM HERE" right="point by point">
      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.7, color: T.ink }}>{where}{games}. {sur(A)} need {Math.max(0, need - st.sa)} more set{need - st.sa === 1 ? "" : "s"}, {sur(B)} {Math.max(0, need - st.sb)}.{st.ga || st.gb ? ` ${sur(L.set >= 0.5 ? A : B)} win this set ${pc(Math.max(L.set, 1 - L.set))} of the time.` : ""} {fav} win{fav === A ? "" : ""} the match {pc(Math.max(L.p, 1 - L.p))} from here.</p>
      <div style={{ fontSize: 10, color: T.faint, letterSpacing: 1, margin: "12px 0 6px" }}>FINAL SCORE FROM HERE ({sur(A)} first)</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{L.scores.map(([k, v]) => <span key={k} style={{ padding: "4px 8px", border: `1px solid ${T.line}`, fontSize: 12, color: T.ink, whiteSpace: "nowrap" }}><b style={{ fontFamily: F.d }}>{k}</b> <span style={{ color: T.dim }}>{pc(v)}</span></span>)}</div>
      <p style={{ margin: "12px 0 0", fontSize: 11, lineHeight: 1.6, color: T.dim }}>The model plays out every remaining point: {sur(A)} wins {pc(L.sv.pA)} of points on serve and {sur(B)} {pc(L.sv.pB)} (set so it matched the ratings before the match; tour average {pc(L.sv.base)}), tiebreaks at 6-6{L.slam ? ", a 10-point one in the final set" : ""}. The scoreboard doesn't show who's serving or the points in the current game, so both are averaged. Updates every 30 seconds.</p>
    </Panel>}
  </>;
}
function IndivMatchScreen({ res, onBack }) {
  const [live, setLive] = useState(res.match.live || null), [row, setRow] = useState(res.row || null);
  useEffect(() => {
    if (!res.row || !res.match.live || res.match.live.over) return;
    let on = true, t = null;
    const pull = async () => {
      if (typeof document !== "undefined" && document.hidden) { t = setTimeout(pull, 15000); return; }
      try {
        const j = await board(res.sport, res.row.slug, ymd(new Date(res.row.date)));
        const r = liveBoard(j, res.sport).find(x => x.id === res.row.id);
        if (r && on) { const r2 = { ...r, slug: res.row.slug }; setRow(r2); setLive(tennisLiveFrom(res.match, r2)); if (r.state === "post") return; }
      } catch (_) { /* keep the last */ }
      if (on) t = setTimeout(pull, 30000);
    };
    t = setTimeout(pull, 30000);
    return () => { on = false; clearTimeout(t); };
  }, [res]);
  const m = res.match, sp = res.sport;
  if (live && row) return <Shell status={live.over ? "final" : "live simulation"}>
    <ScorePanel F={indivFinal(sp, row)} sport={sp} row={row} live={!live.over}/>
    <TennisLivePanel m={m} L={live}/>
    <Panel title="BEFORE THE START" right="from the ratings"><IndivCard m={m} sport={sp}/></Panel>
    <Panel title="HOW THIS IS RATED"><FitNote fit={res.fit} sport={sp} /></Panel>
    <button onClick={onBack} style={{ ...btnStyle(), width: "100%", padding: 12, marginTop: 14 }}>◂ BACK</button>
  </Shell>;
  return <Shell status="matchup">
    <IndivCard m={m} sport={sp} big />
    {sp === "Tennis" && m.bo5 && <Panel title="IF IT'S BEST OF FIVE"><div style={{ fontSize: 12, color: T.ink }}>{m.a.name} {pct1(m.bo5.p)} · {m.b.name} {pct1(1 - m.bo5.p)}</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>{m.bo5.scores.map(([sc, p]) => <span key={sc} style={{ fontSize: 11, padding: "3px 7px", border: `1px solid ${T.line}`, color: T.ink }}>{sc} {pct1(p)}</span>)}</div></Panel>}
    <Panel title="HOW THIS IS RATED"><FitNote fit={res.fit} sport={sp} /></Panel>
    <button onClick={onBack} style={{ ...btnStyle(), width: "100%", padding: 12 }}>◂ BACK</button>
  </Shell>;
}
// ─── TENNIS SIMULATION: the same screen every sport gets. 10,000 matches played point by point from the ratings, each
// player's last 12 months, the head to head, Kalshi's prices, and (live) the current score. ─────────────────────────
const TPF = ["name", "tour", "n", "w", "l", "sw", "sl", "gw", "gl", "tbw", "tbl", "ss", "avg3", "form", "last"];
async function tennisProfile(id) { const f = await dataFile("tennis/players.json"), r = f?.players?.[id]; return r ? Object.fromEntries(TPF.map((k, i) => [k, r[i]])) : null; }
async function tennisH2H(a, b) {
  const f = await dataFile(`tennis/h2h-${h2hShard(a, b)}.json`), lo = String(a) < String(b) ? a : b, h = f?.h2h?.[[a, b].sort().join("-")];
  if (!h) return null;
  const aIsLo = String(a) === String(lo);
  return { a: aIsLo ? h[0] : h[1], b: aIsLo ? h[1] : h[0], last: h[2], event: h[3], score: aIsLo ? h[4] : (parseSetScores(h[4]) || []).map(([x, y]) => `${y}-${x}`).join(" ") };
}
async function tennisMarket(m) {
  try {
    const tour = tourOf(m), series = tour === "wta" ? "KXWTAMATCH" : "KXATPMATCH";
    const evs = await kalshiEvents("live", series), leg = { sport: "Tennis", league: tour, date: m.date, away: { name: m.a.name, abbr: "" }, home: { name: m.b.name, abbr: "" }, market: "ml" };
    const ka = mapLeg({ ...leg, side: "away" }, { [series]: evs }), kb = mapLeg({ ...leg, side: "home" }, { [series]: evs });
    return ka.ok || kb.ok ? { a: ka.ok ? ka : null, b: kb.ok ? kb : null } : null;
  } catch (_) { return null; }
}
async function tennisSimData(res, rowNow) {
  const m = res.match;
  const [pa, pb, h2h] = await Promise.all([tennisProfile(m.a.id), tennisProfile(m.b.id), tennisH2H(m.a.id, m.b.id).catch(() => null)]);
  const tour = m.draw ? tourOf(m) : pa?.tour || pb?.tour || "atp", slam = SLAM.test(m.event || ""), bo = m.bo || (slam && tour === "atp" ? 5 : 3);
  // Dec 14: priced off the books (tennisV7); Kalshi's match prices are fetched only to show them for betting and tailing
  const [mkt] = await Promise.all([tennisMarket({ ...m, draw: m.draw || (tour === "wta" ? "womens-singles" : "mens-singles") }), loadOdds("Tennis").catch(() => null)]);
  const p0 = eloP(m.ra.r, m.rb.r), fit = fitServe(p0, tour, { a: pa ? { avg3: pa.avg3, n3: pa.n } : null, b: pb ? { avg3: pb.avg3, n3: pb.n } : null });
  const row = rowNow || res.row, live = row && row.state === "in" ? readSets(row.away.score, row.home.score, true) : null;
  if (live) { const sa = String(row.away.score || "").split(" ").filter(Boolean).map(Number), sb = String(row.home.score || "").split(" ").filter(Boolean).map(Number); live.gamesSoFar = sa.reduce((x, y) => x + y, 0) + sb.reduce((x, y) => x + y, 0); live.marginSoFar = sa.reduce((x, y) => x + y, 0) - sb.reduce((x, y) => x + y, 0); live.detail = row.detail || ""; }
  const S = tennisSim(live || {}, fit.pA, fit.pB, bo, slam, 10000), pre = live ? tennisSim({}, fit.pA, fit.pB, bo, slam, 4000) : S;
  const known = m.ra.known && m.rb.known, dq = known ? 5 : 2;
  const v7 = live ? null : tennisV7(m, S.pA), bets = v7 ? v7.bets : [];
  return { m, tour, slam, bo, pa, pb, h2h, mkt, fit, S, pre, live, row, bets, v7, known, dq, p0 };
}
const surname = n => String(n || "").trim().split(/\s+/).slice(-1)[0];
const tPct = x => `${(x * 100).toFixed(1)}%`;
const rate = (w, l) => (w + l ? w / (w + l) : null);
function tennisMini(D) {
  const { m, S, pre, live, bets, fit } = D, A = surname(m.a.name), B = surname(m.b.name), fav = S.pA >= 0.5 ? A : B, fp = Math.max(S.pA, 1 - S.pA), out = [];
  if (live) out.push(`LIVE, ${live.detail}: sets ${live.sa}-${live.sb}${live.ga || live.gb ? `, ${live.ga}-${live.gb} in the current set` : ""}. The sims play out every remaining point from here. Before the start the model had ${pre.pA >= 0.5 ? A : B} at ${tPct(Math.max(pre.pA, 1 - pre.pA))}.`);
  const top = Object.entries(S.sets).sort((x, y) => y[1] - x[1])[0];
  out.push(`${fav} wins ${tPct(fp)} of 10,000 simulations, averaging ${S.avgGames.toFixed(1)} games (${A} ${S.avgA.toFixed(1)}, ${B} ${S.avgB.toFixed(1)}${live ? " from here" : ""}). Most likely result: ${top[0]} (${tPct(top[1] / S.n)}).`);
  const eloGap = Math.round(m.ra.r - m.rb.r);
  out.push(`${fav} is favored on the ratings: ${Math.abs(eloGap)} Elo points ${eloGap >= 0 ? `to ${A}` : `to ${B}`}, which the model turns into ${A} winning ${tPct(fit.pA)} of points on serve and ${B} ${tPct(fit.pB)}.`);
  if (D.h2h) out.push(`Head to head: ${A} ${D.h2h.a}-${D.h2h.b} ${B}${D.h2h.last ? `, last met ${D.h2h.last} (${D.h2h.score})` : ""}.`);
  out.push(...tennisCall(D));
  return out;
}
function tennisCall(D) {
  if (D.live) return ["Best bet: no in-game call. The algo makes its call before the first point."];
  const V = D.v7, pc = x => `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1)}%`;
  if (!V || !V.bets.length) return [`${V?.gate || "No sportsbook prices for this match yet"}, so this is the model's lean, not a priced bet.`];
  const p = V.pick;
  if (V.status === "bet") return [`Official pick: ${p.label}. The price is ${pc(p.mev)} over the books' fair ${tPct(p.fair)} (${p.fairN} books), and the model has ${tPct(p.modelP ?? p.wc)}. Grade ${V.grade}. Stake ${p.stake}u (a quarter Kelly at the books' fair chance, 1u cap).`];
  if (V.practice) return [`Practice pick: ${p.label}. ${pc(p.mev)} over the books' fair ${tPct(p.fair)} (${p.fairN} books), model ${tPct(p.modelP ?? p.wc)}. ${p.bar}`];
  return [`Pass. ${p?.bar || V.gate || "No price gap at the books."}`];
}
function tennisRundownSections(D) {
  const { m, S, pa, pb, h2h, fit, tour, bo, slam } = D, A = m.a.name, B = m.b.name, a = surname(A), b = surname(B), sec = [];
  const sets = Object.entries(S.sets).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${tPct(v / S.n)}`).join(", ");
  sec.push({ title: "What 10,000 simulations say", body: `${a} wins ${tPct(S.pA)}, ${b} ${tPct(1 - S.pA)}. Set scores (${a} first): ${sets}. It goes the distance ${tPct(S.deciderPct)} of the time and has at least one tiebreak ${tPct(S.tbPct)}. Expected games: ${S.avgGames.toFixed(1)} in all, ${a} by ${S.avgMargin >= 0 ? "+" : ""}${S.avgMargin.toFixed(1)}. Format: best of ${bo}${slam ? ", Slam rules (10-point tiebreak in the final set)" : ""}.` });
  const who = (nm, r, p) => {
    if (!p) return `${nm}: Elo ${Math.round(r.r)} from ${r.n} matches on file. No matches in the last 12 months on record, so the rating carries it.`;
    const wr = rate(p.w, p.l), sr = rate(p.sw, p.sl), gr = rate(p.gw, p.gl), tr = rate(p.tbw, p.tbl);
    return `${nm}: Elo ${Math.round(r.r)} (${r.n} matches on file). Last 12 months: ${p.w}-${p.l}${wr != null ? ` (${tPct(wr)})` : ""}, sets ${p.sw}-${p.sl}${sr != null ? ` (${tPct(sr)})` : ""}, games ${tPct(gr || 0)} won, tiebreaks ${p.tbw}-${p.tbl}${tr != null ? ` (${tPct(tr)})` : ""}, ${p.ss} straight-set wins. Their best-of-3 matches run ${p.avg3 ?? "–"} games. Last 10: ${p.form || "–"}${p.last ? ` (last played ${p.last})` : ""}.`;
  };
  sec.push({ title: `How the algo rates ${A}`, body: who(A, m.ra, pa) });
  sec.push({ title: `How the algo rates ${B}`, body: who(B, m.rb, pb) });
  sec.push({ title: "Head to head", body: h2h ? `${a} ${h2h.a}-${h2h.b} ${b} all-time on record. Last meeting: ${h2h.last}${h2h.event ? ` at ${h2h.event}` : ""}, ${h2h.score} (${a} first). The head to head is shown, not weighted: the ratings already carry each result.` : "They haven't met in the matches on record." });
  sec.push({ title: "The matchup math", body: `The ratings give ${a} ${tPct(D.p0)} in a best-of-3 match. The model finds the serve-point shares that produce exactly that: ${a} ${tPct(fit.pA)} on serve, ${b} ${tPct(fit.pB)}. The serve level (${tPct(fit.base)}) is set so these two average ${fit.target.toFixed(1)} games a best-of-3 match, from how their matches have gone against the ${tour.toUpperCase()} average of ${TOUR_GAMES[tour]}. Every simulated point is drawn from those shares, with tiebreaks at 6-6.` });
  if (D.bets.length) sec.push({ title: "Against the books", body: D.bets.map(x => `${x.label}: the books' fair ${x.fair != null ? tPct(x.fair) : "–"}${x.fairN ? ` (${x.fairN} books)` : ""} against the algo's ${tPct(x.wc)}${x.mev != null ? `, price gap ${x.mev >= 0 ? "+" : ""}${(x.mev * 100).toFixed(1)}%` : ""}`).join("\n") });
  else sec.push({ title: "Against the market", body: "Kalshi has no price on this match right now, so there's nothing to compare against." });
  sec.push({ title: "Bottom line", body: tennisCall(D).join("\n") });
  return sec;
}
function tennisFactors(D) {
  const { m, pa, pb, h2h, S, bo, known } = D, a = surname(m.a.name), b = surname(m.b.name), out = [];
  const gap = m.ra.r - m.rb.r; out.push({ icon: "📈", label: "Rating gap", side: gap >= 0 ? "a" : "b", desc: `${Math.abs(Math.round(gap))} Elo to ${gap >= 0 ? a : b}` });
  const f = p => (p?.form ? (p.form.match(/W/g) || []).length : null), fa = f(pa), fb = f(pb);
  if (fa != null && fb != null) out.push({ icon: "🔥", label: "Form (last 10)", side: fa > fb ? "a" : fb > fa ? "b" : "neutral", desc: `${a} ${fa}-${pa.form.length - fa}, ${b} ${fb}-${pb.form.length - fb}` });
  const rest = p => (p?.last ? Math.round((Date.now() - Date.parse(p.last)) / 864e5) : null), ra = rest(pa), rb = rest(pb);
  if (ra != null && rb != null) out.push({ icon: "😴", label: "Days since last match", side: "neutral", desc: `${a} ${ra}, ${b} ${rb}` });
  const tb = p => rate(p?.tbw || 0, p?.tbl || 0); if (pa && pb && (pa.tbw + pa.tbl) >= 3 && (pb.tbw + pb.tbl) >= 3) out.push({ icon: "🎯", label: "Tiebreaks (12 months)", side: tb(pa) > tb(pb) ? "a" : "b", desc: `${a} ${pa.tbw}-${pa.tbl}, ${b} ${pb.tbw}-${pb.tbl}; a tiebreak in ${tPct(S.tbPct)} of sims` });
  if (h2h) out.push({ icon: "🤝", label: "Head to head", side: h2h.a > h2h.b ? "a" : h2h.b > h2h.a ? "b" : "neutral", desc: `${a} ${h2h.a}-${h2h.b}` });
  out.push({ icon: "🎾", label: "Format", side: "neutral", desc: `best of ${bo}: the better player wins ${bo === 5 ? "more" : "less"} often than over five` });
  if (!known) out.push({ icon: "⚠️", label: "Sample size", side: "neutral", desc: "one side has few rated matches on file: a lean, never the best of the slate" });
  return out;
}

function TennisSimScreen({ res, onBack, onReset }) {
  const [tab, setTab] = useState("overview"), [D, setD] = useState(null), [err, setErr] = useState(null), [at, setAt] = useState(null);
  useEffect(() => {
    let on = true, t = null;
    const run = async rowNow => {
      try { const d = await tennisSimData(res, rowNow); if (on) { setD(d); setAt(new Date()); } } catch (e) { if (on) setErr(e.message || "Couldn't run the simulation."); }
    };
    run(null);
    const poll = async () => {
      if (typeof document !== "undefined" && document.hidden) { t = setTimeout(poll, 15000); return; }
      try { const j = await board("Tennis", res.row.slug, ymd(new Date(res.row.date))); const r = liveBoard(j, "Tennis").find(x => x.id === res.row.id); if (r && on) { await run({ ...r, slug: res.row.slug }); if (r.state === "post") return; } } catch (_) { /* next time */ }
      if (on) t = setTimeout(poll, 30000);
    };
    if (res.row && res.row.state === "in") t = setTimeout(poll, 30000);
    return () => { on = false; clearTimeout(t); };
  }, [res]);
  if (err) return <Shell status="simulation"><Panel color={NEON.red}><div style={{ fontSize: 13, color: "#FF8095" }}>{err}</div></Panel><button onClick={onBack} style={{ ...btnStyle(), width: "100%", padding: 12, marginTop: 14 }}>◂ BACK</button></Shell>;
  if (!D) return <Shell status="simulating"><Panel><div style={{ fontSize: 12, color: T.dim }}>Running 10,000 matches point by point…</div></Panel></Shell>;
  const { m, S, pa, pb, live, bo, mkt, bets } = D, A = m.a.name, B = m.b.name, a = surname(A), b = surname(B), bk = { away: bets.find(x => x.side === "away"), home: bets.find(x => x.side === "home") };
  const AC = AWAY_DEF, HC = HOME_DEF, conf = !D.known ? "LEAN" : Math.abs(S.pA - 0.5) >= 0.2 ? "HIGH" : Math.abs(S.pA - 0.5) >= 0.08 ? "MODERATE" : "LEAN";
  const confC = { HIGH: "#FFFFFF", MODERATE: T.chrome, LEAN: T.dim }[conf], favC = S.pA >= 0.5 ? AC : HC;
  const chip = (l, v, c = T.ink) => <div key={l} style={{ fontSize: 11, border: `1px solid ${T.line}`, padding: "4px 9px", color: c, whiteSpace: "nowrap" }}><span style={{ color: T.dim }}>{l} </span>{v}</div>;
  const rec = p => (p ? `${p.w}-${p.l} (12 mo)` : "no recent record");
  const Side = ({ nm, r, p, c, al }) => <div style={{ textAlign: al, minWidth: 0 }}>
    <div style={{ fontFamily: F.d, fontWeight: 900, fontSize: "clamp(20px,6vw,38px)", color: c, textShadow: `0 0 18px ${c}99`, lineHeight: 1.05, overflowWrap: "anywhere" }}>{surname(nm).toUpperCase()}</div>
    <div style={{ fontSize: 11, color: T.dim, marginTop: 5, overflowWrap: "anywhere" }}>{nm}</div>
    <div style={{ fontSize: 13, color: c, marginTop: 2 }}>{rec(p)}</div>
    <div style={{ fontSize: 10, color: T.faint, marginTop: 3 }}>Elo {Math.round(r.r)} · {r.n} on file</div>
  </div>;
  const TABS = ["overview", "betting", "rundown", "factors", "players", "scorelines"];
  const mini = tennisMini(D), sections = tennisRundownSections(D), factors = tennisFactors(D);
  const setsSorted = Object.entries(S.sets).sort((x, y) => y[1] - x[1]);
  const prof = p => p ? [["Win % (12 mo)", rate(p.w, p.l)], ["Sets won %", rate(p.sw, p.sl)], ["Games won %", rate(p.gw, p.gl)], ["Tiebreaks won %", rate(p.tbw, p.tbl)]] : [];
  return <Shell status={live ? "live simulation" : "simulation complete"}>
    <Panel color={favC} style={{ marginTop: 16 }}>
      <div style={{ textAlign: "center", fontSize: 11, color: T.dim, marginBottom: 12, overflowWrap: "anywhere" }}>{[m.event, m.round, `best of ${bo}`, m.date ? etDayLabel(m.date) : ""].filter(Boolean).join(" · ")}</div>
      {live && <div style={{ textAlign: "center", fontSize: 12, color: NEON.red, marginTop: -6, marginBottom: 12, fontFamily: F.d, letterSpacing: 1, overflowWrap: "anywhere" }}>● LIVE · {live.detail} · sets {live.sa}-{live.sb}{live.ga || live.gb ? ` · ${live.ga}-${live.gb}` : ""} · simulating what's left{at ? ` · ${at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}` : ""}</div>}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto minmax(0,1fr)", alignItems: "center", gap: 12 }}>
        <Side nm={A} r={m.ra} p={pa} c={AC} al="right"/>
        <div style={{ position: "relative", width: 56, height: 56 }}>
          <svg width="56" height="56" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="none" stroke={T.line} strokeWidth="2"/><circle cx="32" cy="32" r="28" fill="none" stroke={T.chrome} strokeWidth="2" strokeDasharray="30 146" style={{ transformOrigin: "32px 32px", animation: "spin 6s linear infinite" }}/></svg>
          <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: F.d, fontSize: 13, color: T.chrome }}>VS</div>
        </div>
        <Side nm={B} r={m.rb} p={pb} c={HC} al="left"/>
      </div>
      <div style={{ display: "flex", height: 6, marginTop: 16, WebkitMaskImage: SEG, maskImage: SEG }}>
        <div style={{ width: `${S.pA * 100}%`, background: AC, boxShadow: `0 0 10px ${AC}`, transition: "width 1.4s" }}/><div style={{ flex: 1, background: HC, boxShadow: `0 0 10px ${HC}` }}/>
      </div>
      <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", marginTop: 14 }}>
        {chip("confidence", conf, confC)}{chip("xGames", S.avgGames.toFixed(1))}{chip("factors", String(factors.length))}
        {onReset && <button onClick={onReset} style={{ fontSize: 11, color: T.chrome, border: `1px solid ${T.chrome}66`, padding: "4px 10px", background: "none", cursor: "pointer" }}>new matchup</button>}
      </div>
    </Panel>
    <nav className="bb-tabs" style={{ display: "grid", marginTop: 14, border: `1px solid ${T.line}`, background: T.panel }}>
      {TABS.map(t => <button key={t} onClick={() => setTab(t)} style={{ minWidth: 0, padding: "12px 6px", border: "none", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", borderBottom: `2px solid ${tab === t ? T.chrome : "transparent"}`, background: tab === t ? "rgba(143,0,255,0.18)" : "none", color: tab === t ? "#fff" : T.dim, fontFamily: F.d, fontSize: 11, letterSpacing: 1, cursor: "pointer" }}>{t}</button>)}
    </nav>

    {tab === "overview" && <div>
      <Panel title="MATCHUP CONTEXT">
        <div style={{ fontSize: 13, color: T.dim, lineHeight: 1.8 }}>
          <div><b style={{ color: AC }}>{a}</b> {pa ? `${pa.w}-${pa.l} over the last 12 months, last 10 ${pa.form}` : "no matches in the last 12 months on record"}</div>
          <div style={{ marginTop: 6 }}><b style={{ color: HC }}>{b}</b> {pb ? `${pb.w}-${pb.l} over the last 12 months, last 10 ${pb.form}` : "no matches in the last 12 months on record"}</div>
          {D.h2h && <div style={{ marginTop: 6 }}>Head to head: {a} {D.h2h.a}-{D.h2h.b}</div>}
        </div>
      </Panel>
      <Panel title="WIN PROBABILITY" right="10,000 simulations">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 6, alignItems: "center" }}>
          <Ring pct={S.pA * 100} color={AC} label={a.slice(0, 10)}/>
          <Ring pct={S.deciderPct * 100} color={T.dim} label="decider" size={92}/>
          <Ring pct={(1 - S.pA) * 100} color={HC} label={b.slice(0, 10)}/>
        </div>
      </Panel>
      <Panel title="EXPECTED GAMES">
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto minmax(0,1fr)", alignItems: "center", gap: 10 }}>
          <div style={{ textAlign: "center" }}><div style={{ fontFamily: F.d, fontSize: 30, fontWeight: 700, color: AC, textShadow: `0 0 12px ${AC}77` }}>{S.avgA.toFixed(1)}</div><div style={{ fontSize: 11, color: T.dim }}>{a}</div></div>
          <div style={{ textAlign: "center" }}><div style={{ fontSize: 11, color: T.dim }}>game margin</div><div style={{ fontFamily: F.d, fontSize: 16, color: favC }}>{S.avgMargin >= 0 ? a : b} {Math.abs(S.avgMargin).toFixed(1)}</div><div style={{ fontSize: 11, color: T.dim }}>xGames {S.avgGames.toFixed(1)}</div></div>
          <div style={{ textAlign: "center" }}><div style={{ fontFamily: F.d, fontSize: 30, fontWeight: 700, color: HC, textShadow: `0 0 12px ${HC}77` }}>{S.avgB.toFixed(1)}</div><div style={{ fontSize: 11, color: T.dim }}>{b}</div></div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 8, marginTop: 14 }}>
          {[[`${a.toUpperCase()} (BEST BOOK)`, bk.away ? fmtAm(bk.away.odds) : "not posted", bk.away ? `${bk.away.book || ""}${bk.away.fair != null ? ` · fair ${tPct(bk.away.fair)}` : ""} · model ${tPct(S.pA)}` : ""], [`${b.toUpperCase()} (BEST BOOK)`, bk.home ? fmtAm(bk.home.odds) : "not posted", bk.home ? `${bk.home.book || ""}${bk.home.fair != null ? ` · fair ${tPct(bk.home.fair)}` : ""} · model ${tPct(1 - S.pA)}` : ""], ["TIEBREAK IN MATCH", tPct(S.tbPct), `straight sets ${tPct(1 - S.deciderPct)}`]].map(([k, v, sub]) =>
            <div key={k} style={{ minWidth: 0, border: `1px solid ${T.line}`, padding: "10px", textAlign: "center" }}><div style={{ fontSize: 10, color: T.faint, letterSpacing: 1, overflowWrap: "anywhere" }}>{k}</div><div style={{ fontFamily: F.d, fontSize: 15, color: "#fff", marginTop: 4 }}>{v}</div>{sub && <div style={{ fontSize: 10, color: T.dim, marginTop: 3 }}>{sub}</div>}</div>)}
        </div>
      </Panel>
      <Panel title="PLAYER COMPARISON">
        <StatBar label="Elo rating" valA={m.ra.r} valB={m.rb.r} colorA={AC} colorB={HC} fmtA={String(Math.round(m.ra.r))} fmtB={String(Math.round(m.rb.r))}/>
        {pa && pb && prof(pa).map(([l, x], i) => { const y = prof(pb)[i][1]; return x != null && y != null ? <StatBar key={l} label={l} valA={x} valB={y} colorA={AC} colorB={HC} fmtA={tPct(x)} fmtB={tPct(y)}/> : null; })}
        {pa && pb && pa.avg3 && pb.avg3 && <StatBar label="games per best-of-3 match" valA={pa.avg3} valB={pb.avg3} colorA={AC} colorB={HC} fmtA={String(pa.avg3)} fmtB={String(pb.avg3)}/>}
      </Panel>
      <Panel title="MODEL PREDICTION" right={<span style={{ color: confC }}>{conf} confidence</span>}>
        {mini.map((p, i) => <p key={i} style={{ margin: i ? "10px 0 0" : 0, fontSize: 13, color: T.ink, lineHeight: 1.7 }}>{keepScores(p)}</p>)}
        <div style={{ fontSize: 10, color: T.faint, marginTop: 10 }}>The full walkthrough is on the rundown tab.</div>
      </Panel>
      <Panel title="MOST LIKELY FINAL SCORE">
        <div style={{ textAlign: "center", fontFamily: F.d, fontSize: 22, color: "#fff" }}>{a} {setsSorted[0][0]} {b}</div>
        <div style={{ textAlign: "center", fontSize: 11, color: T.dim, marginTop: 4 }}>occurs in {tPct(setsSorted[0][1] / S.n)} of 10,000 simulations</div>
      </Panel>
    </div>}

    {tab === "betting" && <div>
      <Panel title="SPORTSBOOKS" right={D.v7?.mkt ? `best of ${D.v7.mkt.nFresh || D.v7.mkt.nBooks || 0} books` : "not posted"}>
        {!bets.length && <div style={{ fontSize: 12, color: T.dim, lineHeight: 1.6 }}>{live ? "Live: the call is made before the first point; there's no in-play price to read here." : `${D.v7?.gate || "No sportsbook prices for this match yet"}.`}</div>}
        {bets.map(x => <div key={x.key} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 10, alignItems: "baseline", padding: "8px 0", borderTop: `1px solid ${T.line}` }}>
          <div style={{ minWidth: 0 }}><div style={{ fontSize: 13, color: T.ink, overflowWrap: "anywhere" }}>{x.label}</div><div style={{ fontSize: 11, color: T.dim, marginTop: 2, overflowWrap: "anywhere" }}>books' fair {x.fair != null ? tPct(x.fair) : "–"}{x.fairN ? ` (${x.fairN} books)` : ""} · model {tPct(x.modelP ?? x.wc)}</div>{x.bar && <div style={{ fontSize: 10.5, color: x.practice ? NEON.teal : T.faint, marginTop: 2, overflowWrap: "anywhere" }}>{x.bar}</div>}</div>
          <div style={{ textAlign: "right" }}><div style={{ fontFamily: F.d, fontSize: 14, color: x.mev >= V7.minGap && !x.bar ? NEON.green : x.practice ? NEON.teal : T.dim }}>{x.mev != null ? `${x.mev >= 0 ? "+" : ""}${(x.mev * 100).toFixed(1)}%` : "–"}</div><div style={{ fontSize: 10, color: T.dim }}>price gap</div></div>
        </div>)}
        {mkt && (mkt.a || mkt.b) && <div style={{ fontSize: 10.5, color: T.faint, marginTop: 8, lineHeight: 1.5 }}>On Kalshi (to bet or tail there; never used for the call): {[mkt.a && `${a} ${cents(mkt.a.price)}`, mkt.b && `${b} ${cents(mkt.b.price)}`].filter(Boolean).join(" · ")}</div>}
      </Panel>
      <Panel title="THE ALGO'S CALL">{tennisCall(D).map((p, i) => <p key={i} style={{ margin: i ? "10px 0 0" : 0, fontSize: 13, color: T.ink, lineHeight: 1.7 }}>{p}</p>)}</Panel>
      <Panel title="PUBLIC BETTING"><div style={{ fontSize: 12, color: T.dim, lineHeight: 1.6 }}>The public betting sources don't post splits for tennis.</div></Panel>
    </div>}

    {tab === "rundown" && <Panel title="GAME RUNDOWN">
      <div style={{ fontFamily: F.d, fontSize: 17, fontWeight: 700, color: "#fff", lineHeight: 1.4, marginBottom: 16, textShadow: "0 0 14px rgba(143,0,255,0.63)", overflowWrap: "anywhere" }}>{S.pA >= 0.5 ? a : b} {tPct(Math.max(S.pA, 1 - S.pA))}{live ? " from here" : ""}: {setsSorted[0][0]} the likeliest result</div>
      {sections.map((sc, i) => <div key={i} style={{ marginBottom: 16 }}>
        <div style={{ fontFamily: F.d, fontSize: 11, letterSpacing: 1.5, color: T.chrome, marginBottom: 5 }}>{sc.title}</div>
        <div style={{ fontSize: 13, color: T.ink, opacity: .85, lineHeight: 1.8, whiteSpace: "pre-line" }}>{keepScores(sc.body)}</div></div>)}
      <div style={{ fontSize: 10, color: T.faint, marginTop: 12 }}>Written from the sourced data and simulation output only.</div>
    </Panel>}

    {tab === "factors" && <Panel title="FACTORS" right={`${factors.length} in play`}>
      {factors.map((f, i) => <div key={i} style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr) auto", gap: 10, alignItems: "baseline", padding: "8px 0", borderTop: i ? `1px solid ${T.line}` : "none" }}>
        <span>{f.icon}</span>
        <div style={{ minWidth: 0 }}><div style={{ fontSize: 13, color: T.ink }}>{f.label}</div><div style={{ fontSize: 11, color: T.dim, marginTop: 2, lineHeight: 1.5 }}>{f.desc}</div></div>
        <span style={{ fontFamily: F.d, fontSize: 11, color: f.side === "a" ? AC : f.side === "b" ? HC : T.faint, whiteSpace: "nowrap" }}>{f.side === "a" ? a : f.side === "b" ? b : "—"}</span>
      </div>)}
    </Panel>}

    {tab === "players" && [[A, m.ra, pa, AC], [B, m.rb, pb, HC]].map(([nm, r, p, c]) => <Panel key={nm} title={nm.toUpperCase()} color={c} right={p ? p.tour.toUpperCase() : ""}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(120px,1fr))", gap: 8 }}>
        {[["ELO", String(Math.round(r.r))], ["ON FILE", `${r.n} matches`], ["12 MONTHS", p ? `${p.w}-${p.l}` : "–"], ["SETS", p ? `${p.sw}-${p.sl}` : "–"], ["GAMES WON", p ? tPct(rate(p.gw, p.gl) || 0) : "–"], ["TIEBREAKS", p ? `${p.tbw}-${p.tbl}` : "–"], ["STRAIGHT-SET WINS", p ? String(p.ss) : "–"], ["GAMES / BO3", p?.avg3 ? String(p.avg3) : "–"]].map(([k, v]) =>
          <div key={k} style={{ minWidth: 0, border: `1px solid ${T.line}`, background: "rgba(9,2,17,.5)", padding: "9px 10px" }}><div style={{ fontSize: 10, color: T.faint, letterSpacing: 1 }}>{k}</div><div style={{ fontFamily: F.d, fontSize: 14, fontWeight: 700, color: T.ink, marginTop: 3 }}>{v}</div></div>)}
      </div>
      {p?.form && <div style={{ marginTop: 12 }}><div style={{ fontSize: 10, color: T.faint, letterSpacing: 1, marginBottom: 6 }}>LAST 10 (OLDEST → NEWEST)</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>{p.form.split("").map((x, i) => <span key={i} style={{ width: 22, height: 22, display: "inline-flex", alignItems: "center", justifyContent: "center", fontFamily: F.d, fontSize: 11, border: `1px solid ${x === "W" ? NEON.green : NEON.red}88`, color: x === "W" ? NEON.green : NEON.red }}>{x}</span>)}</div>
        <div style={{ fontSize: 11, color: T.dim, marginTop: 8 }}>Last played {p.last}.</div></div>}
    </Panel>)}

    {tab === "scorelines" && <div>
      <Panel title="SET SCORES" right={`${a} first`}>
        {setsSorted.map(([k, v], i) => { const aw = +k.split("-")[0] > +k.split("-")[1], col = aw ? AC : HC;
          return <div key={k} style={{ display: "grid", gridTemplateColumns: "28px 52px minmax(0,1fr) 54px", gap: 10, alignItems: "center", padding: "9px 0", borderBottom: `1px solid ${T.line}` }}>
            <span style={{ fontSize: 11, color: T.faint }}>#{i + 1}</span><span style={{ fontFamily: F.d, fontSize: 13, fontWeight: 700, color: col }}>{k}</span>
            <div style={{ height: 4, background: "rgba(143,0,255,0.18)" }}><div style={{ height: "100%", width: `${(v / setsSorted[0][1]) * 100}%`, background: col, boxShadow: `0 0 8px ${col}` }}/></div>
            <span style={{ textAlign: "right", fontSize: 12, color: col }}>{tPct(v / S.n)}</span></div>; })}
      </Panel>
      <Panel title="TOTAL GAMES" right={`avg ${S.avgGames.toFixed(1)}`}>
        {(() => { const ks = Object.keys(S.games).map(Number).sort((x, y) => x - y), mx = Math.max(...Object.values(S.games));
          return <div style={{ display: "grid", gridTemplateColumns: `repeat(${ks.length},minmax(0,1fr))`, alignItems: "end", gap: 2, height: 110 }}>
            {ks.map(k => <div key={k} title={`${k} games: ${tPct(S.games[k] / S.n)}`} style={{ height: `${(S.games[k] / mx) * 100}%`, background: T.chrome, opacity: .8, minHeight: 1 }}/>)}
          </div>; })()}
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: T.faint, marginTop: 4 }}><span>{Math.min(...Object.keys(S.games).map(Number))}</span><span>games</span><span>{Math.max(...Object.keys(S.games).map(Number))}</span></div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(120px,1fr))", gap: 8, marginTop: 12 }}>
          {[Math.floor(S.avgGames) - 1.5, Math.floor(S.avgGames) + 0.5, Math.floor(S.avgGames) + 2.5].map(l => <div key={l} style={{ border: `1px solid ${T.line}`, padding: "8px 10px", fontSize: 12, color: T.ink }}>Over {l}: <b style={{ fontFamily: F.d }}>{tPct(overProb(S, l))}</b></div>)}
        </div>
      </Panel>
      <Panel title="GAME SPREAD" right={`${a} margin`}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(120px,1fr))", gap: 8 }}>
          {[-4.5, -2.5, 2.5, 4.5].map(l => <div key={l} style={{ border: `1px solid ${T.line}`, padding: "8px 10px", fontSize: 12, color: T.ink }}>{a} {l > 0 ? "+" : ""}{l}: <b style={{ fontFamily: F.d }}>{tPct(coverProb(S, l))}</b></div>)}
        </div>
      </Panel>
    </div>}
    <button onClick={onBack} style={{ ...btnStyle(), width: "100%", padding: 12, marginTop: 14 }}>◂ BACK</button>
  </Shell>;
}

const btnStyle = (on = true) => ({ padding: "9px 12px", border: `1px solid ${on ? T.chrome : T.line}`, background: on ? "rgba(143,0,255,0.2)" : "none", color: on ? "#fff" : T.faint, fontFamily: F.d, fontSize: 11, letterSpacing: 1.5, cursor: on ? "pointer" : "not-allowed" });


// ─── APP ROOT ─────────────────────────────────────────────────────────────────
// ─── BET SLIPS: everyone's slips, graded from the final score, ranked by record and by money ───────────────────
// Who you are comes from the site login (Cloudflare Access); slips live on the server (functions/api), so they follow
// you to any device. The page only reads the board to match picks to games; the server re-checks every game.
const API = typeof location !== "undefined" && location.protocol === "file:" ? "https://bobbys-boardroom.pages.dev/api" : "/api";
async function api(method, path, body) {
  let r;
  try { r = await fetch(`${API}/${path}`, { method, credentials: "same-origin", headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined }); }
  catch (_) { const e = new Error("Couldn't reach the bet slips server. Check your connection."); e.status = 0; throw e; }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || `Server error ${r.status}`); e.status = r.status; throw e; }
  return j;
}
// ---- the slip in progress: picks added from anywhere (the + next to a team on Today's Games) wait in the corner slip
// and are already on NEW SLIP. Kept on this device, so it survives a refresh. Entries: { key, text, choice, kline }.
const CART_LS = "bb.cart";
const cartSubs = new Set();
const cartRead = () => { try { const a = JSON.parse(localStorage.getItem(CART_LS) || "[]"); return Array.isArray(a) ? a.filter(x => x && typeof x.text === "string" && x.text.trim()).slice(0, 20) : []; } catch (_) { return []; } };
let _cart = cartRead();
function cartSet(next) {
  if (JSON.stringify(next) === JSON.stringify(_cart)) return;
  _cart = next;
  try { localStorage.setItem(CART_LS, JSON.stringify(next)); } catch (_) { /* memory only */ }
  cartSubs.forEach(f => f(next));
}
if (typeof window !== "undefined") window.addEventListener("storage", e => { if (e.key === CART_LS) { _cart = cartRead(); cartSubs.forEach(f => f(_cart)); } });
function useCart() {
  const [c, setC] = useState(_cart);
  useEffect(() => { cartSubs.add(setC); setC(_cart); return () => { cartSubs.delete(setC); }; }, []);
  return c;
}
const pickKey = l => (l ? `${l.sport}|${l.eventId}|${l.market}|${l.side}` : "");
// a team's moneyline from a Today's Games row: on the slip, or off it if it's already there
function cartToggle(leg) {
  const k = pickKey(leg);
  if (_cart.some(x => x.key === k)) { cartSet(_cart.filter(x => x.key !== k)); return false; }
  cartSet([..._cart.filter(x => !(x.choice && x.choice.sport === leg.sport && String(x.choice.eventId) === String(leg.eventId) && x.choice.market === leg.market)), { key: k, text: legLabel(leg), choice: leg, kline: null }]);
  return true;
}

// a practice pick tailed from the Practice tab: on the slip at the price the engine took (yours to change), or off it
function cartTail(leg, am) {
  const k = pickKey(leg);
  if (_cart.some(x => x.key === k)) { cartSet(_cart.filter(x => x.key !== k)); return false; }
  const odds = am == null ? "" : oddsPref() === "pct" ? pctTxt1(am) : fmtAm(am);
  cartSet([..._cart.filter(x => !(x.choice && x.choice.sport === leg.sport && String(x.choice.eventId) === String(leg.eventId) && x.choice.market === leg.market)), { key: k, text: legLabel(leg), choice: leg, kline: null, ...(odds ? { odds } : {}) }]);
  return true;
}

// every game on the board today and tomorrow (plus this week's football), as rows a typed pick can match
let _betRows = null;
function loadBetRows() {
  if (_betRows && Date.now() - _betRows.t < 120000) return _betRows.p;
  const days = [...new Set([sportsDay(0), ymd(new Date()), ymd(new Date(Date.now() + 864e5))])];   // last night's late games until 6 AM ET
  const jobs = [];
  const rowsOf = (sp, lg, j) => liveBoard(j, sp).map(x => ({ ...x, sport: sp, league: lg, title: sp === "Tennis" || sp === "MMA" ? x.league : "" }));
  for (const sp of SPORT_KEYS) {
    if (isField(sp) || !ROUTES[sp]) continue;               // golf / racing: no two-sided game to bet here
    for (const d of days) jobs.push(leaguesOn(sp, d).then(lgs => pool(lgs, 6, lg => board(sp, lg, d).then(j => rowsOf(sp, lg, j)).catch(() => null))).then(r => r.filter(Boolean).flat()).catch(() => null));
    if (sp === "NFL" || sp === "CFB" || sp === "GRID") for (const lg of ROUTES[sp].leagues) { const r = ROUTES[sp]; jobs.push(getJSON(`${SITE_BASE}/${r.sport}/${lg}/scoreboard${r.q ? "?" + r.q : ""}`).then(j => rowsOf(sp, lg, j)).catch(() => null)); }
  }
  const p = Promise.all(jobs).then(res => {
    const seen = new Set(), rows = [];
    for (const r of res) for (const x of r || []) { const k = `${x.sport}|${x.id}`; if (!seen.has(k)) { seen.add(k); rows.push(x); } }
    return { rows, reached: res.filter(Boolean).length, tried: res.length };
  });
  _betRows = { t: Date.now(), p };
  return p;
}
const SITE_BASE = "https://site.api.espn.com/apis/site/v2/sports";
const STATUS_C = { pending: T.chrome, won: NEON.green, lost: NEON.red, push: T.dim, cashed: NEON.gold };
const pctTxt = v => (v == null ? "–" : `${(v * 100).toFixed(1)}%`);
const sCash = v => (v == null ? "–" : `${v > 0 ? "+" : ""}${cash(v)}`);
const whenTxt = iso => `${etDayLabel(iso)} · ${new Date(iso).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" })} ET`;
const oneLine = { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
const fieldStyle = (c = T.chrome) => ({ width: "100%", minWidth: 0, boxSizing: "border-box", background: "rgba(9,2,17,.85)", border: `1px solid ${c}55`, color: T.ink, fontFamily: F.m, fontSize: "clamp(13px,3.6vw,14px)", padding: "11px 10px", outline: "none" });
const shortGame = l => (l.market === "kalshi" ? (l.title || "Kalshi market") : l.sport === "Tennis" || l.sport === "MMA" ? gameTxt(l) : `${l.away.abbr || l.away.name} @ ${l.home.abbr || l.home.name}`);
const gameTxt = l => l.market === "kalshi" ? (l.title || "Kalshi market") : (l.sport === "Tennis" || l.sport === "MMA") ? `${l.away.name} vs ${l.home.name}` : `${l.away.name} @ ${l.home.name}`;

function BetSlipsScreen({ onBack, onTools }) {
  const [me, setMe] = useState({ loading: true });
  // the tab it was on comes back after a refresh (someone's page goes back to the tab it was opened from)
  const [tab, setTab] = useState(() => { const t = ssGet("bb.betsTab", "slip"); return ["slip", "mine", "board", "live", "past", "practice"].includes(t) ? t : "slip"; });
  useEffect(() => { if (tab !== "user") ssSet("bb.betsTab", tab); }, [tab]);
  const [who, setWho] = useState(null), [from, setFrom] = useState("board");   // a username whose page is open, and the tab it was opened from
  const [ver, setVer] = useState(0);                          // bump to re-read after a change
  const [kal, setKal] = useState(null), [flash, setFlash] = useState(null);   // this device's Kalshi key (never readable, only usable)
  useEffect(() => { api("GET", "me").then(j => setMe({ username: j.username, practice: !!j.practice })).catch(e => setMe({ err: e.message, status: e.status })); }, []);
  useEffect(() => { if (!me.loading && !me.practice && tab === "practice") setTab("slip"); }, [me.loading, me.practice, tab]);   // only for the logins allowed to see it
  useEffect(() => { if (me.username) savedKey(me.username).then(k => setKal(k || null)).catch(() => setKal(null)); }, [me.username]);
  // this device's Kalshi: every open position shows up here, even ones bought in the Kalshi app
  useEffect(() => {
    if (!kal) return;
    let on = true, timer = null;
    const run = async () => {
      if (typeof document === "undefined" || !document.hidden) { const r = await syncKalshi(kal).catch(() => null); if (on && r && r.added + r.updated + r.cashed > 0) setVer(v => v + 1); }
      if (on) timer = setTimeout(run, 90000);
    };
    run();
    return () => { on = false; clearTimeout(timer); };
  }, [kal]);
  const open = u => { setFrom(tab === "user" ? from : tab); setWho(u); setTab("user"); };
  // every pick still undecided comes along, upcoming or live (live ones are bought live on Kalshi); only finished legs stay behind


  return <Shell status={me.username || "bet slips"}>
    <div style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", alignItems: "center", gap: 12, marginTop: 16 }}>
      <button onClick={onBack} style={btnStyle()}>◂ BACK</button>
      <div style={{ ...oneLine, textAlign: "right", fontFamily: F.d, fontSize: 18, letterSpacing: 4, color: "#fff", textShadow: `0 0 14px ${T.brand}` }}>BET SLIPS</div>
    </div>
    {me.loading && <Panel><div style={{ fontSize: 12, color: T.dim }}>Loading…</div></Panel>}
    {me.err && <Panel title="BET SLIPS" color={NEON.red}><div style={{ fontSize: 13, color: "#FF8095", lineHeight: 1.6 }}>{me.err}</div></Panel>}
    {!me.loading && !me.err && !me.username && <UsernamePanel onDone={u => setMe(x => ({ ...x, username: u }))}/>}
    {me.username && <>
      <nav className={me.practice ? "bb-subtabs bb-subtabs6" : "bb-subtabs"} style={{ display: "grid", marginTop: 14, border: `1px solid ${T.line}`, background: T.panel }}>
        {[["slip", "NEW SLIP"], ["mine", "MY BETS"], ["board", "LEADERBOARD"], ["live", "LIVE TICKETS"], ["past", "PAST TICKETS"], ...(me.practice ? [["practice", "PRACTICE"]] : [])].map(([k, t]) => <button key={k} onClick={() => { setTab(k); setWho(null); setFlash(null); }} style={{ ...oneLine, padding: "12px 2px", border: "none", borderBottom: `2px solid ${tab === k ? T.chrome : "transparent"}`, background: tab === k ? "rgba(143,0,255,0.18)" : "none", color: tab === k ? "#fff" : T.dim, fontFamily: F.d, fontSize: "clamp(9px,2.8vw,11px)", letterSpacing: "clamp(0px,0.2vw,1px)", cursor: "pointer" }}>{t}</button>)}
      </nav>
      {tab === "slip" && <NewSlip kal={kal} onTools={onTools} onPlaced={msg => { setFlash(msg || null); setVer(v => v + 1); setTab("mine"); }}/>}
      {tab === "live" && flash && <div style={{ marginTop: 14, padding: "10px 12px", border: `1px solid ${NEON.green}66`, background: "rgba(43,255,136,.07)", fontSize: 12, color: T.ink, lineHeight: 1.5 }}>✓ {flash}</div>}
      {tab === "live" && <Tickets key={`live${ver}`} kind="live" onOpen={open} kal={kal} onTools={onTools} onCashed={m => { setFlash(m); setVer(v => v + 1); }} onTailed={msg => { setFlash(`${msg ? `${msg} ` : ""}Tail placed. It's in My Bets.`); setVer(v => v + 1); }}/>}
      {tab === "past" && <Tickets key={`past${ver}`} kind="past" onOpen={open}/>}
      {tab === "mine" && flash && <div style={{ marginTop: 14, padding: "10px 12px", border: `1px solid ${NEON.green}66`, background: "rgba(43,255,136,.07)", fontSize: 12, color: T.ink, lineHeight: 1.5 }}>✓ {flash}</div>}
      {tab === "mine" && <Bettor key={`me${ver}`} path="slips" mine kal={kal} onCashed={m => setFlash(m)} onChange={() => setVer(v => v + 1)} onRenamed={u => { setMe(x => ({ ...x, username: u })); setVer(v => v + 1); }} username={me.username}/>}
      {tab === "board" && <Leaderboard key={`lb${ver}`} onOpen={open}/>}
      {tab === "practice" && me.practice && <PracticeTab onSlip={() => setTab("slip")}/>}
      {tab === "user" && who && <Bettor key={`u${who}${ver}`} path={`user/${encodeURIComponent(who)}`} backLabel={{ board: "LEADERBOARD", live: "LIVE TICKETS", past: "PAST TICKETS" }[from] || "LEADERBOARD"} onBackBoard={() => setTab(from)}/>}
    </>}
  </Shell>;
}

// ─── PRACTICE: every practice pick, live edge and news alert in one place (Dec 13) ─────────────────────────────
// Only for the logins the /api function lets see it (functions/api canPractice): the tab isn't drawn for anyone else,
// and the data comes from /api/practice, which answers 404 to everyone else.
const prPct = x => (x == null ? "–" : `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1)}%`);
const prU = x => (x == null ? "" : `${x >= 0 ? "+" : ""}${Number(x).toFixed(2)}u`);
const prResC = r => (r === "W" ? NEON.green : r === "L" ? NEON.red : r === "P" ? NEON.gold : T.faint);
const prWhen = ms => { try { return new Date(ms).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); } catch (_) { return ""; } };
function PracticeTab({ onSlip }) {
  const [d, setD] = useState(null), [err, setErr] = useState(null), [view, setView] = useState("picks"), [sp, setSp] = useState("All"), [more, setMore] = useState(60);
  useEffect(() => { let on = true; const pull = () => api("GET", "practice").then(j => on && setD(j)).catch(e => on && setErr(e.message)); pull(); const t = setInterval(pull, 5 * 60e3); return () => { on = false; clearInterval(t); }; }, []);
  // live practice: the practice picks still to be graded, followed on today's board (scores refresh every minute)
  const [board, setBoard] = useState(null);
  useEffect(() => { let on = true; const pull = () => { if (typeof document !== "undefined" && document.hidden) return; loadBetRows().then(b => on && setBoard(b)).catch(() => {}); }; pull(); const t = setInterval(pull, 60e3); return () => { on = false; clearInterval(t); }; }, []);
  const cart = useCart(), inCart = new Set(cart.map(x => x.key));
  const tracked = useMemo(() => {
    if (!d?.picks) return [];
    const rows = board?.rows || [], ord = { in: 0, pre: 1, post: 2, off: 3 };
    return d.picks.filter(p => !p.res).map(p => ({ ...p, now: practiceNow(p, practiceRow(p, rows)) }))
      .sort((a, b) => (ord[a.now.state] ?? 3) - (ord[b.now.state] ?? 3) || `${a.day} ${a.now.date || ""}`.localeCompare(`${b.day} ${b.now.date || ""}`));
  }, [d, board]);
  if (err && !d) return <Panel title="PRACTICE" color={NEON.red}><div style={{ fontSize: 13, color: "#FF8095" }}>{err}</div></Panel>;
  if (!d) return <Panel><div style={{ fontSize: 12, color: T.dim }}>Loading…</div></Panel>;
  if (!d.updated) return <Panel title="PRACTICE"><div style={{ fontSize: 12, color: T.dim, lineHeight: 1.6 }}>Nothing compiled yet. The next data run (every ~5 minutes) builds it.</div></Panel>;
  const sports = ["All", ...d.sports.filter(s => s.rec.n + s.rec.pending > 0).map(s => s.sport)];
  const f = x => sp === "All" || x.sport === sp, tt = d.total || {};
  const chip = (on, label, onClick, c = T.chrome) => <button key={label} onClick={onClick} style={{ padding: "6px 10px", border: `1px solid ${on ? c : T.line}`, background: on ? "rgba(143,0,255,.2)" : "none", color: on ? "#fff" : T.dim, fontFamily: F.d, fontSize: 9.5, letterSpacing: 1.2, cursor: "pointer", flex: "none" }}>{label}</button>;
  const stat = (k, v, c = T.ink, sub) => <div style={{ minWidth: 0, padding: "10px 10px", border: `1px solid ${T.line}`, background: "rgba(14,4,26,.5)" }}>
    <div style={{ fontFamily: F.d, fontSize: 9, letterSpacing: 1.5, color: T.faint }}>{k}</div><div style={{ fontFamily: F.m, fontSize: 17, color: c, marginTop: 4, ...oneLine }}>{v}</div>{sub && <div style={{ fontSize: 10.5, color: T.dim, marginTop: 2, ...oneLine }}>{sub}</div>}</div>;
  const row = (key, c, top, mid, bottom) => <div key={key} style={{ padding: "9px 10px", marginBottom: 6, borderLeft: `3px solid ${c}`, background: "rgba(14,4,26,.5)", minWidth: 0 }}>
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8, alignItems: "baseline" }}>{top}</div>
    {mid && <div style={{ fontSize: 11.5, color: T.ink, marginTop: 3, overflowWrap: "anywhere", lineHeight: 1.5 }}>{mid}</div>}
    {bottom && <div style={{ fontSize: 10.5, color: T.dim, marginTop: 2, overflowWrap: "anywhere", lineHeight: 1.5 }}>{bottom}</div>}</div>;
  const resTag = (res, u, pending = "PENDING") => <span style={{ fontFamily: F.d, fontSize: 10, letterSpacing: 1, color: prResC(res), whiteSpace: "nowrap" }}>{res ? `${res} ${prU(u)}` : pending}</span>;
  const picks = d.picks.filter(f), live = tracked.filter(f), news = d.news.filter(f);
  const inNow = tracked.filter(x => x.now.state === "in"), upNow = inNow.filter(x => x.now.now === "W").length, preN = tracked.filter(x => x.now.state === "pre").length;
  const nowTag = { W: ["WINNING", NEON.green], L: ["LOSING", NEON.red], P: ["EVEN", NEON.gold] };
  return <>
    <Panel title="PRACTICE" right={`updated ${prWhen(Date.parse(d.updated))}`}>
      <div style={{ fontSize: 12, color: T.dim, lineHeight: 1.6, marginBottom: 10 }}>Practice picks clear every v7 bar (a 2%+ price gap over the books' fair price from 6+ fresh books, model not against it) except one: the market hasn't yet shown {V7.clvMin} bets that beat the closing line on average, with the 95% lower bound above zero. Closing-line value is the proof; wins and losses this early are mostly luck.</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 8 }}>
        {stat("PRACTICE PICKS", `${tt.w}-${tt.l}`, T.ink, `${prU(tt.units)} · ${tt.pending} pending`)}
        {stat("LIVE PRACTICE", board ? `${inNow.length} live` : `${tracked.length} open`, inNow.length ? NEON.teal : T.ink, board ? `${upNow} winning now · ${preN} to tail` : "checking scores…")}
        {stat("NEWS ALERTS", `${d.news.filter(x => x.res).length} graded`, T.ink, `${d.news.length} logged`)}
      </div>
    </Panel>
    <Panel title="PROOF BY SPORT" right={`${V7.clvMin} bets beating the close turns a market official`}>
      <div style={{ display: "grid", gap: 6 }}>
        {d.sports.filter(s => s.rec.n + s.rec.pending > 0).map(s => <div key={s.sport} style={{ padding: "9px 10px", border: `1px solid ${T.line}`, background: "rgba(14,4,26,.5)", minWidth: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}><b style={{ fontFamily: F.d, fontSize: 11, letterSpacing: 2, color: "#fff" }}>{s.sport}</b>
            <span style={{ fontSize: 11, color: T.dim }}>picks {s.rec.w}-{s.rec.l}{s.rec.p ? `-${s.rec.p}` : ""} {prU(s.rec.units)}{s.rec.pending ? ` · ${s.rec.pending} pending` : ""}{(() => { const n = tracked.filter(x => x.sport === s.sport && x.now.state === "in").length; return n ? ` · ${n} live now` : ""; })()}</span></div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 6, marginTop: 7 }}>
            {["ML", "SPR", "TOT"].map(m => { const q = s.proof[m], w = Math.min(100, (q.n / V7.clvMin) * 100), col = q.clv == null ? T.faint : q.proven ? NEON.green : q.clv < 0 ? NEON.red : NEON.gold; return <div key={m} style={{ minWidth: 0 }}>
              <div style={{ fontSize: 10, color: T.faint, ...oneLine }}>{{ ML: "Moneyline", SPR: "Spread", TOT: "Total" }[m]} · {q.n}/{V7.clvMin}</div>
              <div style={{ height: 4, background: "rgba(167,80,255,.18)", marginTop: 3 }}><div style={{ width: `${w}%`, height: 4, background: col }}/></div>
              <div style={{ fontSize: 11, color: col, marginTop: 3, ...oneLine }}>{q.clv == null ? "no closes yet" : `CLV ${prPct(q.clv)}${q.proven ? " · proven" : ""}`}</div></div>; })}
          </div>
        </div>)}
      </div>
    </Panel>
    <Panel>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{[["picks", `PICKS · ${picks.length}`], ["live", `LIVE · ${live.length}`], ["news", `NEWS · ${news.length}`]].map(([k, t]) => chip(view === k, t, () => { setView(k); setMore(60); }))}</div>
      <div style={{ display: "flex", gap: 6, overflowX: "auto", marginTop: 8, paddingBottom: 2 }}>{sports.map(x => chip(sp === x, x, () => { setSp(x); setMore(60); }, NEON.teal))}</div>
      <div style={{ marginTop: 10 }}>
        {view === "picks" && (picks.length ? picks.slice(0, more).map((x, i) => row(`p${i}`, x.twoSided ? NEON.gold : prResC(x.res),
          <><span style={{ fontSize: 12.5, color: x.twoSided ? T.dim : T.ink, ...oneLine }}><b>{x.bet}</b> {fmtAm(x.odds)}{x.book ? ` · ${x.book}` : ""}</span>{x.twoSided ? <span style={{ fontFamily: F.d, fontSize: 9.5, letterSpacing: 1, color: NEON.gold, whiteSpace: "nowrap" }}>NOT COUNTED</span> : resTag(x.res, x.u, x.status === "closed" ? "GRADING" : "PENDING")}</>,
          `${x.sport} · ${x.away} @ ${x.home}${x.score ? ` · final ${x.score[0]}-${x.score[1]}` : ""} · ${x.day} ${x.time}`,
          <>gap {prPct(x.gap)}{x.model != null ? ` · model ${(x.model * 100).toFixed(0)}%` : ""}{x.stake != null ? ` · stake ${x.stake}u` : ""} · close {x.closeFair != null ? `${(x.closeFair * 100).toFixed(1)}% fair` : "–"} · <span style={{ color: x.clv == null ? T.dim : x.clv >= 0 ? NEON.green : NEON.red }}>CLV {prPct(x.clv)}</span> · taken {prWhen(x.at)}{x.twoSided && <span style={{ color: NEON.gold }}> · the other side of this game was logged first, so one of the two prices was stale: not counted</span>}</>))
          : <div style={{ fontSize: 12, color: T.dim }}>No practice picks{sp !== "All" ? ` in ${sp}` : ""} in the last {d.days} days.</div>)}
        {view === "live" && (live.length ? live.slice(0, more).map((x, i) => { const n = x.now, leg = n.leg, on = leg && inCart.has(pickKey(leg)), tg = n.state === "in" ? nowTag[n.now] : null;
          const c = n.state === "in" ? (tg ? tg[1] : NEON.teal) : n.state === "pre" ? T.chrome : T.faint;
          const status = n.state === "in" ? <span style={{ fontFamily: F.d, fontSize: 10, letterSpacing: 1, color: c, whiteSpace: "nowrap" }}>● {tg ? tg[0] : "LIVE"}</span>
            : <span style={{ fontFamily: F.d, fontSize: 10, letterSpacing: 1, color: c, whiteSpace: "nowrap" }}>{n.state === "pre" ? "UPCOMING" : n.state === "post" ? "FINAL · GRADING" : "PENDING"}</span>;
          return row(`l${i}`, c,
            <><span style={{ fontSize: 12.5, color: T.ink, ...oneLine }}><b>{x.bet}</b> {fmtAm(x.odds)}{x.book ? ` · ${x.book}` : ""}</span>{status}</>,
            `${x.sport} · ${x.away} @ ${x.home}${n.score ? ` · ${n.score[0]}-${n.score[1]}` : ""} · ${n.state === "in" || n.state === "post" ? n.detail : `${x.day} ${x.time}`}`,
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8, alignItems: "center" }}>
              <span style={{ minWidth: 0 }}>gap {prPct(x.gap)}{x.model != null ? ` · model ${(x.model * 100).toFixed(0)}%` : ""}{x.stake != null ? ` · stake ${x.stake}u` : ""} · taken {prWhen(x.at)}{n.state === "off" ? " · not on today's board yet" : ""}</span>
              {n.state === "pre" && leg && <button onClick={() => cartTail(leg, x.odds)} aria-pressed={on} style={{ padding: "6px 10px", border: `1px solid ${on ? NEON.teal : T.chrome}`, background: on ? "rgba(23,242,208,.16)" : "rgba(143,0,255,.2)", color: "#fff", fontFamily: F.d, fontSize: 9.5, letterSpacing: 1.5, cursor: "pointer", whiteSpace: "nowrap" }}>{on ? "✓ ON SLIP" : "TAIL"}</button>}
            </div>); })
          : <div style={{ fontSize: 12, color: T.dim }}>No open practice picks{sp !== "All" ? ` in ${sp}` : ""}. New ones show here as soon as they're taken.</div>)}
        {view === "live" && cart.length > 0 && <button onClick={onSlip} style={{ ...btnStyle(true), width: "100%", marginTop: 4 }}>OPEN NEW SLIP · {cart.length} ON IT</button>}
        {view === "news" && (news.length ? news.slice(0, more).map((x, i) => row(`n${i}`, prResC(x.res),
          <><span style={{ fontSize: 12.5, color: T.ink, ...oneLine }}><b>{x.team}</b> · {x.player}{x.pos ? ` (${x.pos})` : ""}: {x.to}</span>{resTag(x.res, x.u)}</>,
          `${x.sport} · bet the ${x.bet} side ${x.price != null ? `${fmtAm(x.price)}${x.venue ? ` at ${x.venue}` : ""}` : ""} · was ${x.from}`,
          `fair when seen ${x.fairAt != null ? `${(x.fairAt * 100).toFixed(1)}%` : "–"} → close ${x.closeFair != null ? `${(x.closeFair * 100).toFixed(1)}%` : "–"} · CLV ${prPct(x.clv)}${x.unmoved ? " · flagged not priced in" : ""} · ${x.day} ${x.time}`))
          : <div style={{ fontSize: 12, color: T.dim }}>No news alerts{sp !== "All" ? ` in ${sp}` : ""}.</div>)}
        {((view === "picks" ? picks : view === "live" ? live : news).length > more) && <button onClick={() => setMore(m => m + 100)} style={{ ...btnStyle(), width: "100%", marginTop: 4 }}>SHOW MORE</button>}
      </div>
    </Panel>
  </>;
}

function UsernamePanel({ onDone, current = "" }) {
  const [u, setU] = useState(current), [err, setErr] = useState(null), [busy, setBusy] = useState(false);
  const ok = USERNAME_RE.test(u.trim());
  const save = async () => { setBusy(true); setErr(null); try { const j = await api("POST", "me", { username: u.trim() }); onDone(j.username); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  return <Panel title="PICK A USERNAME" right="shown on the leaderboards">
    <div style={{ fontSize: 12, color: T.dim, lineHeight: 1.6, marginBottom: 10 }}>This is the name everyone sees next to your record and winnings. Your email stays private.</div>
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8 }}>
      <input value={u} onChange={e => setU(e.target.value)} onKeyDown={e => e.key === "Enter" && ok && !busy && save()} placeholder="3–16 letters, numbers or _" maxLength={16} style={fieldStyle()}/>
      <button onClick={save} disabled={!ok || busy} style={{ ...btnStyle(ok && !busy), padding: "0 16px" }}>{busy ? "…" : "SAVE"}</button>
    </div>
    {err && <div style={{ marginTop: 8, fontSize: 12, color: "#FF8095" }}>{err}</div>}
  </Panel>;
}

// ---------- the slip: one pick per line, odds on the right, + for another line; the amount underneath ----------
// odds shown as American (-120) or as percentages (54%, the way Kalshi prices): remembered on this device
const ODDS_LS = "bb.oddsFmt";
const oddsPref = () => { try { return localStorage.getItem(ODDS_LS) === "pct" ? "pct" : "am"; } catch (_) { return "am"; } };
const pctTxt1 = a => String(Math.round(amToPct(a) * 10) / 10);
let _lineId = 1;
const blankLine = () => ({ id: _lineId++, text: "", odds: "", choice: null });
// a tail slip: opens right under the ticket in LIVE TICKETS
function TailBox({ title, onClose, children }) {
  return <div style={{ marginTop: 8, border: `1px solid ${NEON.gold}88`, background: "rgba(255,194,38,.05)", padding: "12px" }}>
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 10, alignItems: "center", marginBottom: 10 }}>
      <span style={{ minWidth: 0, fontFamily: F.d, fontSize: 11, letterSpacing: 1.5, color: NEON.gold, overflowWrap: "anywhere" }}>{title}</span>
      <button aria-label="close tail" onClick={onClose} style={{ background: "none", border: `1px solid ${T.line}`, color: T.dim, fontFamily: F.m, fontSize: 11, padding: "4px 9px", cursor: "pointer", whiteSpace: "nowrap" }}>close</button>
    </div>
    {children}
  </div>;
}
function NewSlip({ onPlaced, kal, onTools, seed = null, onUnseed }) {
  // tailing: their open picks, their odds (yours to change); each line stays tied to their exact game and bet until you edit it
  // a new slip starts from the slip in progress (picks added with + on Today's Games); a tail starts from the ticket
  const [lines, setLines] = useState(() => (seed?.legs.length ? seed.legs.map(l => ({ ...blankLine(), text: legLabel(l), odds: oddsPref() === "pct" ? pctTxt1(l.odds) : fmtAm(l.odds), seed: l }))
    : seed ? [blankLine()] : _cart.length ? _cart.map(x => ({ ...blankLine(), text: x.text, choice: x.choice || null, kline: x.kline ?? null, odds: x.odds || "" })) : [blankLine()]));
  // ...and every change to it is the slip in progress (the corner slip on the other screens shows the same picks)
  const asCart = ls => ls.filter(l => l.text.trim()).map(l => ({ key: l.choice ? pickKey(l.choice) : `t:${l.text.trim().toLowerCase()}`, text: l.text, choice: l.choice || null, kline: l.kline ?? null, ...(l.odds ? { odds: l.odds } : {}) }));
  useEffect(() => { if (!seed) cartSet(asCart(lines)); }, [lines, seed]);
  const cartNow = useCart();
  useEffect(() => {
    if (seed || JSON.stringify(cartNow) === JSON.stringify(asCart(lines))) return;
    setLines(ls => { const by = new Map(ls.filter(l => l.choice).map(l => [pickKey(l.choice), l]));
      const next = cartNow.map(x => by.get(x.key) || { ...blankLine(), text: x.text, choice: x.choice || null, kline: x.kline ?? null, odds: x.odds || "" });
      return next.length ? next : [blankLine()]; });
  }, [cartNow]);
  const [stake, setStake] = useState("");
  const [board, setBoard] = useState(null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(null);
  const [kOn, setKOn] = useState(true), [review, setReview] = useState(false), [note, setNote] = useState(null);
  const [fmt, setFmtState] = useState(oddsPref);
  // switching converts whatever odds are already typed
  const setFmt = f => { if (f === fmt) return; setLines(ls => ls.map(l => { const a = readOddsAs(l.odds, fmt); return a == null ? l : { ...l, odds: f === "pct" ? pctTxt1(a) : fmtAm(a) }; })); setFmtState(f); try { localStorage.setItem(ODDS_LS, f); } catch (_) { /* fine */ } };
  const toK = !!kal && kOn;
  // every open Kalshi sports market (the data job's index): picks the scoreboards don't carry are matched here
  const [kidx, setKidx] = useState(null);
  useEffect(() => { let on = true; loadBetRows().then(b => on && setBoard(b)); dataFile("kalshi/sports.json").then(f => on && setKidx(indexMarkets(f))).catch(() => on && setKidx([])); return () => { on = false; }; }, []);
  const rows = board?.rows || [];
  const read = useMemo(() => lines.map(l => {
    if (!l.text.trim()) return { l, empty: true };
    const res0 = board ? resolvePick(parsePick(l.text), rows) : { status: "loading" };
    const kh = board && kidx ? kalshiSearch(l.text, kidx, 6).map(kalshiLeg) : [];
    // the scoreboards first; when they have nothing, Kalshi's own markets; Kalshi's matches also go in the "or:" list
    const res = res0.leg ? { ...res0, others: [...(res0.others || []), ...kh.slice(0, 3)] } : kh.length ? { status: "ok", leg: kh[0], others: kh.slice(1, 5) } : res0;
    // nothing is on the line until a match is clicked: typing only finds the matches
    // a tailed line comes already chosen: the same game and bet as the ticket it was copied from
    const sr = l.seed && board ? rows.find(r => r.sport === l.seed.sport && String(r.id) === String(l.seed.eventId)) : null;
    const ks = l.seed?.market === "kalshi" ? { market: "kalshi", kalshi: true, side: "yes", line: null, ticker: l.seed.ticker, sport: l.seed.sport, league: l.seed.league, eventId: l.seed.ticker, date: l.seed.date, state: "pre", name: l.seed.name, title: l.seed.title, away: l.seed.away, home: l.seed.home } : null;   // a Kalshi market: buy-only
    const now = l.choice && !l.choice.kalshi && board ? rows.find(r => r.sport === l.choice.sport && String(r.id) === String(l.choice.eventId)) : null;
    const base = (now ? { ...l.choice, state: now.state, date: now.date } : l.choice) || ks || (sr ? legFromRow(sr, l.seed) : null), leg = base && l.kline != null ? { ...base, line: l.kline } : base;
    const odds = readOddsAs(l.odds, fmt);
    return { l: base && !l.choice ? { ...l, choice: base } : l, res, leg, odds, ready: !!leg && !leg.kalshi && leg.state === "pre" && odds != null };
  }), [lines, board, kidx, fmt]);
  const kmap = useKalshiMap(kal, toK, read.map(x => (x.empty ? null : x.leg)));
  // sending to Kalshi: each line's price is Kalshi's, and every line has to be on Kalshi
  // a game in progress can be bought live on Kalshi (its live price); a slip that's only tracked stays pre-game
  const rd = toK ? read.map((x, i) => (x.empty ? x : { ...x, k: kmap[i], odds: kmap[i]?.ok ? kmap[i].am : null, ready: !!x.leg && (x.leg.state === "pre" || x.leg.state === "in") && !!kmap[i]?.ok })) : read;
  const used = rd.filter(x => !x.empty);
  const liveSeeded = read.some(x => !x.empty && x.l.seed && x.leg && x.leg.state === "in");
  const amt = Math.round(Number(stake) * 100) / 100;
  const price = used.length && used.every(x => x.odds != null) ? slipPrice(used.map(x => x.odds), amt) : null;
  const canPlace = used.length > 0 && used.every(x => x.ready) && amt > 0 && !busy;
  const set = (id, patch) => setLines(ls => ls.map(l => (l.id === id ? { ...l, ...patch } : l)));
  const legsOut = odds => used.map((x, i) => ({ pick: x.l.text.trim(), sport: x.leg.sport, league: x.leg.league, eventId: x.leg.eventId, date: x.leg.date, market: x.leg.market, side: x.leg.side, line: x.leg.line, odds: odds ? odds[i] : x.odds,
    ...(x.leg.kalshi ? { ticker: x.leg.ticker, name: x.leg.name, title: x.leg.title } : {}) }));
  const place = async () => {
    if (toK) { setErr(null); setNote(null); setReview(true); return; }
    setBusy(true); setErr(null);
    try {
      await api("POST", "slips", { stake: amt, legs: legsOut(), ...(seed ? { tail: seed.id } : {}) });
      if (!seed) cartSet([]);                                  // placed: the slip in progress is done
      setLines([blankLine()]); setStake(""); onPlaced();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  // bought on Kalshi: now it's tracked here at what it actually cost
  const kalshiDone = async r => {
    try {
      await api("POST", "slips", { stake: r.cost, legs: legsOut(r.legOdds), kalshi: r.kalshi, ...(seed ? { tail: seed.id } : {}) });
      if (!seed) cartSet([]);
      setReview(false); setLines([blankLine()]); setStake(""); onPlaced(r.summary);
    } catch (e) { setReview(false); setErr(`${r.summary} It's on Kalshi, but saving it here failed: ${e.message} Add it again with Kalshi switched off to track it.`); }
  };
  const Box = seed ? TailBox : Panel;
  return <Box title={seed ? `TAIL ${seed.from.toUpperCase()}` : "NEW SLIP"} right={seed ? null : board ? `${rows.filter(r => r.state === "pre").length} games open` : "loading games…"} onClose={onUnseed}>
    {seed && <div style={{ fontSize: 12, color: T.ink, lineHeight: 1.55, marginBottom: 12 }}>
        {seed.legs.length ? <>The picks are loaded{toK ? " at Kalshi's prices." : " at their odds. Change the odds to the price you're getting."}{seed.left ? ` ${seed.left} pick${seed.left > 1 ? "s are" : " is"} already decided, so ${seed.left > 1 ? "they were" : "it was"} left off.` : ""}{seed.props ? ` ${seed.props} player prop${seed.props > 1 ? "s" : ""} from their book can't be placed here, so ${seed.props > 1 ? "they were" : "it was"} left off.` : ""}{liveSeeded && !toK ? (kal ? " Some of these games are live: switch Send to Kalshi on to bet them live." : " Some of these games are live: connect Kalshi in Tools → Kalshi to bet them live.") : ""}</> : "Every pick on that ticket is already decided, so there's nothing left to tail."}
    </div>}
    {!seed && <div style={{ fontSize: 11, color: T.dim, lineHeight: 1.6, marginBottom: 12 }}>One pick per line: <span style={{ color: T.ink }}>Real Madrid ML</span>, <span style={{ color: T.ink }}>Lakers -3.5</span>, <span style={{ color: T.ink }}>Chiefs/Bills over 47.5</span>, <span style={{ color: T.ink }}>Arsenal draw</span>. Odds on the right. Two or more lines make a parlay. Games already underway can be bet live when the slip goes to Kalshi.</div>}
    {!kal && onTools && <button onClick={onTools} style={{ display: "block", width: "100%", marginBottom: 12, padding: "9px 12px", border: `1px dashed ${T.line}`, background: "none", color: T.dim, fontFamily: F.m, fontSize: 11, textAlign: "left", cursor: "pointer", lineHeight: 1.5 }}>Want slips sent to your Kalshi account? Connect it in <span style={{ color: T.chrome, textDecoration: "underline" }}>Tools → Kalshi</span>.</button>}
    {kal && <button onClick={() => { setKOn(!kOn); setReview(false); }} aria-pressed={toK} style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr) auto", gap: 10, alignItems: "center", width: "100%", marginBottom: 12, padding: "10px 12px", border: `1px solid ${toK ? NEON.teal : T.line}`, background: toK ? "rgba(23,242,208,.08)" : "none", color: T.ink, cursor: "pointer", textAlign: "left", fontFamily: F.m }}>
      <span style={{ width: 34, height: 18, borderRadius: 9, background: toK ? NEON.teal : T.line, position: "relative", display: "inline-block" }}><span style={{ position: "absolute", top: 2, left: toK ? 18 : 2, width: 14, height: 14, borderRadius: 7, background: "#fff", transition: "left .15s" }}/></span>
      <span style={{ minWidth: 0, fontSize: 12, lineHeight: 1.4 }}>{toK ? `Send to Kalshi${kal.env === "demo" ? " (demo)" : ""}: priced at Kalshi's odds, confirmed before it's bought` : "Track only (not sent to Kalshi)"}</span>
      <span style={{ fontFamily: F.d, fontSize: 10, letterSpacing: 1, color: toK ? NEON.teal : T.faint }}>{toK ? "ON" : "OFF"}</span>
    </button>}
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 10, alignItems: "center", marginBottom: 12 }}>
      <span style={{ fontSize: 10, color: T.faint, letterSpacing: 1 }}>ODDS AS</span>
      <div role="group" aria-label="odds format" style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,auto))", border: `1px solid ${T.line}` }}>
        {[["am", "−120"], ["pct", "54%"]].map(([k, t]) => <button key={k} onClick={() => setFmt(k)} aria-pressed={fmt === k} aria-label={k === "am" ? "American odds" : "percent odds"} style={{ padding: "7px 14px", border: "none", background: fmt === k ? "rgba(143,0,255,0.3)" : "none", color: fmt === k ? "#fff" : T.dim, fontFamily: F.d, fontSize: 12, cursor: "pointer", whiteSpace: "nowrap" }}>{t}</button>)}
      </div>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 72px 40px", gap: 8, fontSize: 10, color: T.faint, letterSpacing: 1, marginBottom: 6 }}><span>PICK</span><span>{toK ? "KALSHI" : fmt === "pct" ? "ODDS %" : "ODDS"}</span><span/></div>
    {read.map((x, i) => {
      const last = i === read.length - 1;
      return <div key={x.l.id} style={{ marginBottom: 12 }}>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 72px 40px", gap: 8 }}>
          <input aria-label={`pick ${i + 1}`} value={x.l.text} onChange={e => set(x.l.id, { text: e.target.value, choice: null, seed: null })} placeholder={i ? "Another pick" : "Real Madrid ML"} style={x.leg ? { ...fieldStyle(NEON.green), color: NEON.green, fontWeight: 700 } : fieldStyle()}/>
          {toK ? <input aria-label={`odds ${i + 1}`} readOnly value={rd[i].k?.ok ? (fmt === "pct" ? `${Math.round(rd[i].k.price * 100)}%` : fmtAm(rd[i].k.am)) : ""} placeholder="Kalshi" title="Kalshi's current price" style={{ ...fieldStyle(NEON.teal), textAlign: "right", fontFamily: F.d, padding: "11px 8px", color: "#fff" }}/>
            : <input aria-label={`odds ${i + 1}`} value={x.l.odds} onChange={e => set(x.l.id, { odds: (fmt === "pct" ? e.target.value.replace(/[^\d.%]/g, "") : e.target.value.replace(/[^\d+-]/g, "")).slice(0, 7) })} placeholder={fmt === "pct" ? "52.4" : "-110"} inputMode={fmt === "pct" ? "decimal" : "numeric"} style={{ ...fieldStyle(), textAlign: "right", fontFamily: F.d, padding: "11px 8px", color: x.l.odds && x.odds == null ? "#FF8095" : T.ink }}/>}
          {last
            ? <button aria-label="add a line" onClick={() => setLines(ls => [...ls, blankLine()])} style={{ ...btnStyle(), padding: 0, fontSize: 18 }}>+</button>
            : <button aria-label={`remove line ${i + 1}`} onClick={() => setLines(ls => ls.filter(l => l.id !== x.l.id))} style={{ ...btnStyle(false), padding: 0, fontSize: 16, cursor: "pointer", color: T.dim }}>×</button>}
        </div>
        <PickMatch fmt={fmt} toK={toK} x={toK ? { ...x, l: { ...x.l, odds: "k" }, odds: 0 } : x} onChoose={leg => set(x.l.id, { text: legLabel(leg), choice: leg, kline: null })}/>
        {toK && x.leg && (x.leg.kalshi || x.leg.state === "pre" || x.leg.state === "in") && <KalshiLine k={rd[i].k} onLine={line => set(x.l.id, { kline: line })}/>}
      </div>;
    })}
    <div style={{ fontSize: 10, color: T.faint, letterSpacing: 1, margin: "4px 0 6px" }}>BET AMOUNT</div>
    <div style={{ position: "relative" }}>
      <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: T.dim, fontFamily: F.d }}>$</span>
      <input aria-label="bet amount" value={stake} onChange={e => setStake(e.target.value.replace(/[^\d.]/g, "").slice(0, 10))} placeholder="10.00" inputMode="decimal" style={{ ...fieldStyle(), paddingLeft: 26, fontFamily: F.d }}/>
    </div>
    <div style={{ marginTop: 12, border: `1px solid ${T.line}`, background: "rgba(143,0,255,.07)", padding: "12px" }}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 10, alignItems: "baseline" }}>
        <span style={{ ...oneLine, fontFamily: F.d, fontSize: 11, letterSpacing: 2, color: T.chrome }}>{used.length > 1 ? `PARLAY · ${used.length} LEGS` : "STRAIGHT BET"}</span>
        <span style={{ fontFamily: F.d, fontSize: 20, fontWeight: 700, color: "#fff", whiteSpace: "nowrap" }}>{toK && used.length > 1 ? "QUOTE" : price ? oddsAs(price.am, fmt) : "–"}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 8, marginTop: 10 }}>
        {(toK && used.length === 1 && rd.find(x => !x.empty)?.k?.ok && amt > 0 ? (z => [["COST", cash(z.cost)], ["TO WIN", cash(z.payout - z.cost)], ["PAYOUT", cash(z.payout)]])(sizeOrder(amt, rd.find(x => !x.empty).k.price))
          : toK && used.length > 1 ? [["BET", amt > 0 ? cash(amt) : "–"], ["PRICE", "on request"], ["PAYOUT", "with quote"]]
          : [["BET", amt > 0 ? cash(amt) : "–"], ["TO WIN", price?.profit != null ? cash(price.profit) : "–"], ["PAYOUT", price?.payout != null ? cash(price.payout) : "–"]]).map(([k, v]) =>
          <div key={k} style={{ minWidth: 0 }}><div style={{ fontSize: 10, color: T.faint, letterSpacing: 1 }}>{k}</div><div style={{ ...oneLine, fontFamily: F.d, fontSize: 14, color: k === "TO WIN" ? NEON.green : T.ink, marginTop: 3 }}>{v}</div></div>)}
      </div>
    </div>
    {err && <div style={{ marginTop: 10, padding: "10px 12px", border: "1px solid #FF335566", background: "rgba(255,51,85,.08)", fontSize: 12, color: "#FF8095", lineHeight: 1.5 }}>{err}</div>}
    {note && <div style={{ marginTop: 10, padding: "10px 12px", border: `1px solid ${NEON.green}66`, background: "rgba(43,255,136,.07)", fontSize: 12, color: T.ink, lineHeight: 1.5 }}>{note}</div>}
    {review && toK ? <KalshiReview kal={kal} plan={used.map(x => ({ k: x.k }))} stake={amt} onDone={kalshiDone} onCancel={() => setReview(false)}/>
      : <button onClick={place} disabled={!canPlace} style={{ width: "100%", marginTop: 12, padding: 14, border: `1px solid ${canPlace ? (toK ? NEON.teal : T.chrome) : T.line}`, background: canPlace ? (toK ? "rgba(23,242,208,.18)" : "rgba(143,0,255,0.3)") : "none", color: canPlace ? "#fff" : T.faint, fontFamily: F.d, fontSize: 13, letterSpacing: 3, cursor: canPlace ? "pointer" : "not-allowed" }}>{busy ? "PLACING…" : used.some(x => !x.leg) ? "TAP A PICK ON EVERY LINE" : toK ? "REVIEW ON KALSHI" : "PLACE SLIP"}</button>}
    {board && board.reached < board.tried && <div style={{ fontSize: 10, color: T.faint, marginTop: 8 }}>{board.tried - board.reached} of {board.tried} scoreboards didn't answer; some games may be missing.</div>}
  </Box>;
}
// ─── KALSHI on the slip: each person's own key, kept on their device; every order confirmed before it's sent ─────
// A 401 can come from two places: the site (your Boardroom login has run out: nothing to do with Kalshi) or Kalshi
// itself (the signature was turned down). Kalshi's own refusals say why, and a device clock that is off by more than
// a few seconds makes every signature look stale, so that is checked against Kalshi's clock.
function kalshi401(r, j, rec, m) {
  if (!r.headers.get("x-from-kalshi") || j?.login) return "Your Boardroom login has expired, so the site couldn't pass this to Kalshi. Your Kalshi key is still saved on this device: refresh the page, log back in, and try again.";
  const kd = Date.parse(r.headers.get("x-kalshi-date") || ""), skew = Number.isFinite(kd) ? Math.round((kalshiNow() - kd) / 1000) : null;
  if (skew != null && Math.abs(skew) > 20) return `Kalshi turned the request down on the time even after the site matched Kalshi's clock (${Math.abs(skew)} seconds ${skew > 0 ? "ahead" : "behind"}). Try again in a moment; if it keeps happening, set the date and time to automatic in your device settings. Your key is fine.`;
  if (!rec?.key) return "Kalshi needs your key for this. Connect it in Tools → Kalshi.";
  return `Kalshi didn't accept the key (Kalshi: "${String(m).slice(0, 120)}"). If you deleted or replaced this key on kalshi.com, connect the new one in Tools → Kalshi.`;
}
// A phone whose clock is off makes Kalshi turn every signature down. Kalshi's own clock comes back on every relayed
// answer (x-kalshi-date), so the gap is learned and every signature is timed by Kalshi's clock instead of the phone's;
// a refusal for a stale time is retried once, re-signed on Kalshi's clock. The phone's settings are never needed.
const KSKEW_SS = "bb.kalshiSkew";
let _kSkew = (() => { try { const v = Number(sessionStorage.getItem(KSKEW_SS)); return Number.isFinite(v) ? v : 0; } catch (_) { return 0; } })();
const kalshiNow = () => Date.now() + _kSkew;
function learnSkew(r) {
  const kd = Date.parse(r.headers.get("x-kalshi-date") || ""); if (!Number.isFinite(kd)) return null;
  const off = kd + 500 - Date.now();                          // the header is to the second: aim at the middle of it
  if (Math.abs(off - _kSkew) > 1500) { _kSkew = Math.round(off); try { sessionStorage.setItem(KSKEW_SS, String(_kSkew)); } catch (_) { /* fine */ } }
  return off;
}
async function kalshiCall(rec, method, sub, body, retried = false) {
  const env = rec?.env || "live", headers = rec?.key ? await signHeaders(rec, method, `${API_ROOT}/${sub}`, kalshiNow()) : {};
  let r;
  try { r = await fetch(`${API}/kalshi/${env}/${sub}`, { method, credentials: "same-origin", headers: { ...headers, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }); }
  catch (_) { throw new Error("Couldn't reach Kalshi. Check your connection and try again."); }
  const before = _kSkew, off = r.headers.get("x-from-kalshi") ? learnSkew(r) : null;
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const m = j?.error?.message || j?.error?.code || j?.message || j?.error || `Kalshi said no (${r.status})`;
    // the time was off: sign again on Kalshi's clock (once; an order is never sent twice, since Kalshi refused this one)
    if (r.status === 401 && !retried && rec?.key && off != null && Math.abs(off - before) > 1500) return kalshiCall(rec, method, sub, body, true);
    if (r.status === 401) throw new Error(kalshi401(r, j, rec, String(m)));
    throw new Error(/insufficient/i.test(String(m)) ? `Kalshi says there isn't enough cash for this order where this market trades (Kalshi: "${String(m).slice(0, 160)}").` : String(m));
  }
  return j;
}
// What Kalshi actually filled for one order (GET portfolio/fills): the record a slip keeps is this, never a quote's
// numbers. Fills land a moment after an order executes, so it's read a few times; null if Kalshi never lists them.
async function kalshiFilled(kal, orderId, side = "yes", tries = 6) {
  if (!orderId) return null;
  for (let i = 0; i < tries; i++) {
    const j = await kalshiCall(kal, "GET", `portfolio/fills?order_id=${encodeURIComponent(orderId)}&limit=100`).catch(() => null);
    const t = fillTotals((j?.fills || []).filter(f => !f.order_id || f.order_id === orderId), side);
    if (t) return t;
    await new Promise(r => setTimeout(r, 500));
  }
  return null;
}
// ---- SYNC: every open position on this person's Kalshi (bought here or in the Kalshi app) becomes a ticket ----
// Runs on this device with their own key: reads the positions, looks up each market (and a combo's legs) on Kalshi's
// public data, and hands the site what it needs. A synced ticket that's no longer open was either settled (it grades
// itself from Kalshi's result) or sold in the app (settled here as cashed out at what Kalshi says it made).
let _syncing = null;
async function syncKalshi(kal) {
  if (!kal) return null;
  if (_syncing) return _syncing;
  _syncing = (async () => {
    const positions = [];
    let cursor = "";
    for (let i = 0; i < 5; i++) {
      const j = await kalshiCall(kal, "GET", `portfolio/positions?count_filter=position&limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
      positions.push(...(j.market_positions || []));
      cursor = j.cursor || "";
      if (!cursor) break;
    }
    const open = positions.filter(p => parseFloat(p.position_fp ?? p.position) !== 0);
    const mkts = {}, pub = { env: kal.env };
    const getM = t => (t in mkts ? null : kalshiCall(pub, "GET", `markets/${encodeURIComponent(t)}`).then(j => { mkts[t] = j.market || {}; }).catch(() => { mkts[t] = {}; }));
    for (let i = 0; i < open.length; i += 6) await Promise.all(open.slice(i, i + 6).map(p => getM(p.ticker)));
    const legT = [...new Set(open.flatMap(p => (mkts[p.ticker]?.mve_selected_legs || []).map(l => l.market_ticker)))];
    for (let i = 0; i < legT.length; i += 6) await Promise.all(legT.slice(i, i + 6).map(getM));
    const r = await api("POST", "slips/sync", { env: kal.env, positions: syncPayload(open, mkts) });
    let cashed = 0;
    for (const g of r.gone || []) {
      const m = await kalshiCall(pub, "GET", `markets/${encodeURIComponent(g.ticker)}`).then(j => j.market).catch(() => null);
      if (!m || m.result || /settled|finalized|determined|closed/.test(String(m.status || ""))) continue;      // settled: grading takes it
      const p = (await kalshiCall(kal, "GET", `portfolio/positions?ticker=${encodeURIComponent(g.ticker)}`).catch(() => ({}))).market_positions?.find(x => x.ticker === g.ticker);
      if (!p || parseFloat(p.position_fp ?? p.position) !== 0) continue;
      const made = (parseFloat(p.realized_pnl_dollars) || 0) - (parseFloat(p.fees_paid_dollars) || 0);
      await api("POST", `slips/${g.id}/cashout`, { proceeds: Math.max(0, Math.round((g.stake + made) * 100) / 100), sale: { how: "order" } }).then(() => { cashed++; }).catch(() => {});
    }
    return { added: r.added || 0, updated: r.updated || 0, cashed };
  })().finally(() => { setTimeout(() => { _syncing = null; }, 0); });
  return _syncing;
}

// the cash a buy needs, on the shard its market trades on (see planFunding in src/kalshi.js)
async function kalshiFundingPlan(kal, ticker, need) {
  const [mj, bal] = await Promise.all([kalshiCall({ env: kal.env }, "GET", `markets/${encodeURIComponent(ticker)}`).catch(() => null), kalshiCall(kal, "GET", "portfolio/balance")]);
  const ix = mj?.market?.exchange_index, shard = Number.isInteger(ix) ? ix : null;
  return planFunding(bal, shard, need);
}
// move the cash, then wait until Kalshi shows it on the market's shard (transfers settle asynchronously)
async function kalshiMoveFunds(kal, plan) {
  for (const m of plan.moves) await kalshiCall(kal, "POST", "portfolio/intra_exchange_instance_transfer", transferBody(m, crypto.randomUUID()));
  const t0 = Date.now();
  while (Date.now() - t0 < 15000) {
    await new Promise(r => setTimeout(r, 1200));                 // the balance endpoint allows about one call a second
    const b = await kalshiCall(kal, "GET", "portfolio/balance").catch(() => null);
    const v = parseFloat((b?.balance_breakdown || []).find(x => Number(x.exchange_index) === plan.shard)?.balance || "0");
    if (v >= plan.need - 1e-9) return true;
  }
  return false;
}
const shardName = ix => (ix === 3 ? "sports (tennis, baseball, basketball)" : ix === 1 ? "combos" : ix === 2 ? "crypto and commodities" : ix === 0 ? "default" : `#${ix}`);
// Kalshi's markets for the series a slip needs, refreshed every minute
const _kx = {};
async function kalshiEvents(env, series) {
  const k = `${env}|${series}`;
  if (_kx[k] && Date.now() - _kx[k].t < 60000) return _kx[k].p;
  const p = kalshiCall({ env }, "GET", `events?series_ticker=${series}&status=open&with_nested_markets=true&limit=200`).then(j => j.events || []).catch(() => []);
  _kx[k] = { t: Date.now(), p };
  return p;
}
const kalshiMoney = d => cash(d);

function KalshiPanel({ username, kal, setKal }) {
  const [keyId, setKeyId] = useState(""), [pem, setPem] = useState(""), [env, setEnv] = useState("live"), [busy, setBusy] = useState(false), [err, setErr] = useState(null), [bal, setBal] = useState(null);
  useEffect(() => { if (!kal) { setBal(null); return; } kalshiCall(kal, "GET", "portfolio/balance").then(j => setBal({ ok: true, v: (j.balance ?? 0) / 100 })).catch(e => setBal({ ok: false, msg: e.message })); }, [kal]);
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      const { key, kind } = await importKey(pem);
      const rec = { keyId: keyId.trim(), key, kind, env, added: new Date().toISOString(), tail: keyId.trim().slice(-4) };
      await kalshiCall(rec, "GET", "portfolio/balance");                    // proves the key works before it's kept
      await saveKey(username, rec); setPem(""); setKeyId(""); setKal(rec);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const file = async f => { if (f) setPem(await f.text()); };
  if (kal) return <><Panel title="KALSHI" right={kal.env === "demo" ? "DEMO (practice money)" : "LIVE"} color={NEON.green}>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))", gap: 8 }}>
      {[["STATUS", "Connected", NEON.green], ["API KEY", `••••${kal.tail || ""}`, T.ink], ["BALANCE", bal == null ? "…" : bal.ok ? kalshiMoney(bal.v) : "—", T.ink]].map(([k, v, c]) => <div key={k} style={{ minWidth: 0, border: `1px solid ${T.line}`, background: "rgba(9,2,17,.5)", padding: "9px 10px" }}>
        <div style={{ fontSize: 10, color: T.faint, letterSpacing: 1 }}>{k}</div><div style={{ fontFamily: F.d, fontSize: 14, fontWeight: 700, color: c, marginTop: 3, overflowWrap: "anywhere" }}>{v}</div></div>)}
    </div>
    {bal && !bal.ok && <div style={{ marginTop: 10, fontSize: 12, color: "#FF8095", lineHeight: 1.5 }}>{bal.msg}</div>}
    <div style={{ fontSize: 12, color: T.dim, lineHeight: 1.7, marginTop: 12 }}>Your key is saved on this device only, in a form even this site can't read back. Each order is signed here and passed to Kalshi; the site's server never sees your key. On another phone or computer, add it there too.</div>
    <button onClick={async () => { await forgetKey(username); setKal(null); }} style={{ ...btnStyle(), marginTop: 12 }}>REMOVE KEY FROM THIS DEVICE</button>
  </Panel><SyncPanel kal={kal}/></>;
  const ok = keyId.trim().length > 8 && /BEGIN/.test(pem) && !busy;
  return <Panel title="CONNECT KALSHI" right="your own API key">
    <div style={{ fontSize: 12, color: T.dim, lineHeight: 1.7 }}>On kalshi.com: Account &amp; security → API Keys → Create key. Copy the Key ID and download the private key file, then add both here. The key stays on this device: it's stored so even this site can't read it back, every order is signed here, and nothing is sent to Kalshi until you confirm it.</div>
    <div style={{ fontSize: 10, color: T.faint, letterSpacing: 1, margin: "12px 0 6px" }}>ACCOUNT</div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", border: `1px solid ${T.line}` }}>
      {[["live", "LIVE"], ["demo", "DEMO (practice)"]].map(([k, t]) => <button key={k} onClick={() => setEnv(k)} style={{ padding: "10px 4px", border: "none", background: env === k ? "rgba(143,0,255,0.22)" : "none", borderBottom: `2px solid ${env === k ? T.chrome : "transparent"}`, color: env === k ? "#fff" : T.dim, fontFamily: F.d, fontSize: 11, letterSpacing: 1, cursor: "pointer" }}>{t}</button>)}
    </div>
    <div style={{ fontSize: 10, color: T.faint, letterSpacing: 1, margin: "12px 0 6px" }}>KEY ID</div>
    <input aria-label="Kalshi key ID" value={keyId} onChange={e => setKeyId(e.target.value)} placeholder="a952bcbe-ec3b-4b5b-b8f9-…" autoComplete="off" spellCheck={false} style={fieldStyle()}/>
    <div style={{ fontSize: 10, color: T.faint, letterSpacing: 1, margin: "12px 0 6px" }}>PRIVATE KEY</div>
    <textarea aria-label="Kalshi private key" value={pem} onChange={e => setPem(e.target.value)} placeholder={"-----BEGIN RSA PRIVATE KEY-----\n…\n-----END RSA PRIVATE KEY-----"} rows={5} autoComplete="off" spellCheck={false} style={{ ...fieldStyle(), fontSize: 11, resize: "vertical", lineHeight: 1.4 }}/>
    <label style={{ display: "inline-block", marginTop: 8, fontSize: 11, color: T.chrome, cursor: "pointer", textDecoration: "underline" }}>or choose the key file<input type="file" accept=".key,.pem,.txt" onChange={e => file(e.target.files?.[0])} style={{ display: "none" }}/></label>
    {err && <div style={{ marginTop: 10, padding: "10px 12px", border: "1px solid #FF335566", background: "rgba(255,51,85,.08)", fontSize: 12, color: "#FF8095", lineHeight: 1.5 }}>{err}</div>}
    <button onClick={save} disabled={!ok} style={{ width: "100%", marginTop: 12, padding: 13, border: `1px solid ${ok ? T.chrome : T.line}`, background: ok ? "rgba(143,0,255,0.3)" : "none", color: ok ? "#fff" : T.faint, fontFamily: F.d, fontSize: 12, letterSpacing: 2, cursor: ok ? "pointer" : "not-allowed" }}>{busy ? "CHECKING WITH KALSHI…" : "SAVE ON THIS DEVICE"}</button>
  </Panel>;
}

// Keep my Kalshi synced (opt-in): this device asks Kalshi for a READ-ONLY key (it can see positions, never trade or move
// money) and hands it to the site, so bets made in the Kalshi app show up even when this person isn't on the site.
function SyncPanel({ kal }) {
  const [st, setSt] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState(null);
  const load = () => api("GET", "kalshi-sync").then(setSt).catch(e => setErr(e.message));
  useEffect(() => { load(); }, []);
  const on = async () => {
    setBusy(true); setErr(null);
    try {
      const g = await kalshiCall(kal, "POST", "api_keys/generate", { name: "Bobby's Boardroom sync (read-only)", scopes: ["read"] });
      if (!g.api_key_id || !g.private_key) throw new Error("Kalshi didn't hand back a read-only key. Try again.");
      await api("POST", "kalshi-sync", { env: kal.env, keyId: g.api_key_id, pem: g.private_key });
      await load();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const off = async () => {
    setBusy(true); setErr(null);
    try { const r = await api("DELETE", "kalshi-sync"); if (r.keyId && r.env === kal.env) await kalshiCall(kal, "DELETE", `api_keys/${encodeURIComponent(r.keyId)}`).catch(() => {}); await load(); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return <Panel title="KEEP MY KALSHI SYNCED" right={st?.on ? "ON" : "OFF"} color={st?.on ? NEON.green : T.chrome}>
    <div style={{ fontSize: 12, color: T.dim, lineHeight: 1.7 }}>Bets you make in the Kalshi app show up on Live Tickets even when you're not on this site. Turning it on makes a separate <b style={{ color: T.ink }}>read-only</b> Kalshi key for the site: it can see your positions but can't place trades or move money. Your trading key stays on this device. Turn it off any time and that read-only key is deleted.</div>
    {st?.on && <div style={{ marginTop: 10, fontSize: 12, color: T.ink, lineHeight: 1.6 }}>On · read-only key ••••{st.tail}{st.synced ? ` · last synced ${new Date(st.synced).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}` : ""}{st.error ? <span style={{ color: "#FF8095" }}> · {st.error}</span> : null}</div>}
    {err && <div style={{ marginTop: 10, padding: "10px 12px", border: "1px solid #FF335566", background: "rgba(255,51,85,.08)", fontSize: 12, color: "#FF8095", lineHeight: 1.5 }}>{err}</div>}
    {st && <button onClick={st.on ? off : on} disabled={busy} aria-label={st.on ? "turn off sync" : "turn on sync"} style={{ ...btnStyle(!busy), width: "100%", marginTop: 12, padding: 12 }}>{busy ? "…" : st.on ? "TURN OFF (DELETES THE READ-ONLY KEY)" : "TURN ON"}</button>}
  </Panel>;
}

// ─── TOOLS: Kalshi (each person's own key) and THE BOOK (blackjack basic strategy) ──────────────────────────────────
function ToolsScreen({ onBack, start = "book", onTab }) {
  const [tab, setTab0] = useState(start), setTab = t => { setTab0(t); onTab && onTab(t); }, [me, setMe] = useState({ loading: true }), [kal, setKal] = useState(null);
  useEffect(() => { api("GET", "me").then(j => setMe({ username: j.username })).catch(e => setMe({ err: e.message })); }, []);
  useEffect(() => { if (me.username) savedKey(me.username).then(k => setKal(k || null)).catch(() => setKal(null)); }, [me.username]);
  return <Shell status="tools">
    <div style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", alignItems: "center", gap: 12, marginTop: 16 }}>
      <button onClick={onBack} style={btnStyle()}>◂ BACK</button>
      <div style={{ textAlign: "right", fontFamily: F.d, fontSize: 18, letterSpacing: 4, color: "#fff", textShadow: `0 0 14px ${T.brand}` }}>TOOLS</div>
    </div>
    <nav style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", marginTop: 14, border: `1px solid ${T.line}`, background: T.panel }}>
      {[["book", "THE BOOK"], ["kalshi", kal ? "KALSHI ✓" : "KALSHI"]].map(([k, t]) => <button key={k} onClick={() => setTab(k)} style={{ padding: "12px 4px", border: "none", borderBottom: `2px solid ${tab === k ? T.chrome : "transparent"}`, background: tab === k ? "rgba(143,0,255,0.18)" : "none", color: tab === k ? "#fff" : T.dim, fontFamily: F.d, fontSize: 11, letterSpacing: 1.5, cursor: "pointer" }}>{t}</button>)}
    </nav>
    {tab === "book" && <TheBook/>}
    {tab === "kalshi" && <>
      {me.loading && <Panel><div style={{ fontSize: 12, color: T.dim }}>Loading…</div></Panel>}
      {me.err && <Panel color={NEON.red}><div style={{ fontSize: 13, color: "#FF8095", lineHeight: 1.6 }}>{me.err}</div></Panel>}
      {!me.loading && !me.err && !me.username && <UsernamePanel onDone={u => setMe({ username: u })}/>}
      {me.username && <KalshiPanel username={me.username} kal={kal} setKal={setKal}/>}
    </>}
  </Shell>;
}

// THE BOOK: the chart, in the Boardroom's colors, plus a checker for one hand
const BOOK_C = { H: { bg: "rgba(241,230,255,.06)", fg: T.ink }, S: { bg: "rgba(255,194,38,.85)", fg: "#1a0f00" }, D: { bg: "rgba(43,255,136,.78)", fg: "#03140a" }, Ds: { bg: "rgba(23,242,208,.62)", fg: "#021412" },
  Y: { bg: "rgba(43,255,136,.78)", fg: "#03140a" }, N: { bg: "rgba(241,230,255,.06)", fg: T.dim }, "Y/N": { bg: "rgba(23,242,208,.62)", fg: "#021412" }, SUR: { bg: "rgba(255,51,85,.82)", fg: "#fff" }, "-": { bg: "transparent", fg: "transparent" } };
function BookGrid({ title, rows }) {
  const cell = { display: "flex", alignItems: "center", justifyContent: "center", height: "clamp(24px,6.4vw,34px)", fontFamily: F.d, fontWeight: 700, fontSize: "clamp(8px,2.5vw,13px)", letterSpacing: 0, whiteSpace: "nowrap", overflow: "hidden" };
  const cols = "minmax(34px,1.15fr) repeat(10,minmax(0,1fr))";
  return <Panel title={title} right="dealer upcard →">
    <div style={{ display: "grid", gridTemplateColumns: cols, gap: 2 }}>
      <span style={{ ...cell, color: T.faint, fontSize: "clamp(7px,2.1vw,10px)" }}>HAND</span>
      {UP.map(u => <span key={u} style={{ ...cell, color: T.chrome, background: "rgba(143,0,255,.16)" }}>{u}</span>)}
      {rows.map(([k, r]) => [
        <span key={`k${k}`} style={{ ...cell, justifyContent: "flex-start", paddingLeft: 4, color: "#fff", background: "rgba(143,0,255,.10)", fontSize: k.length > 4 ? "clamp(7px,2.1vw,11px)" : cell.fontSize }}>{k}</span>,
        ...r.map((x, i) => <span key={`${k}${i}`} title={`${k} vs ${UP[i]}: ${KEY.find(([c]) => c === x)?.[1] || ""}`} style={{ ...cell, background: BOOK_C[x].bg, color: BOOK_C[x].fg, boxShadow: x === "S" || x === "D" || x === "Y" || x === "SUR" ? `inset 0 0 0 1px rgba(255,255,255,.12)` : "none" }}>{x === "-" ? "" : x}</span>),
      ])}
    </div>
  </Panel>;
}
const HAND_OPTS = [...Array.from({ length: 17 }, (_, i) => ({ v: `h${21 - i}`, t: `Hard ${21 - i}`, h: { type: "hard", total: 21 - i } })),
  ...["A,9", "A,8", "A,7", "A,6", "A,5", "A,4", "A,3", "A,2"].map(k => ({ v: `s${k}`, t: `Soft ${k}`, h: { type: "soft", key: k } })),
  ...["A,A", "T,T", "9,9", "8,8", "7,7", "6,6", "5,5", "4,4", "3,3", "2,2"].map(k => ({ v: `p${k}`, t: `Pair ${k}`, h: { type: "pair", key: k } }))];
function TheBook() {
  const [hand, setHand] = useState("h16"), [up, setUp] = useState("10"), [das, setDas] = useState(true), [sur, setSur] = useState(true);
  const h = HAND_OPTS.find(o => o.v === hand), call = bookCall(h.h, up, { das, surrender: sur }), c = BOOK_C[call.code] || BOOK_C.H;
  const tog = (on, set, label) => <button onClick={() => set(!on)} aria-pressed={on} style={{ padding: "8px 6px", border: `1px solid ${on ? T.chrome : T.line}`, background: on ? "rgba(143,0,255,.2)" : "none", color: on ? "#fff" : T.dim, fontFamily: F.m, fontSize: 11, cursor: "pointer", lineHeight: 1.35, overflowWrap: "anywhere" }}>{on ? "✓ " : ""}{label}</button>;
  return <>
    <Panel color={NEON.gold} style={{ marginTop: 14 }}>
      <div style={{ textAlign: "center" }}>
        <div style={{ fontFamily: F.d, fontSize: "clamp(22px,7vw,34px)", fontWeight: 900, letterSpacing: 4, color: "#fff", textShadow: `0 0 18px ${NEON.gold}88` }}>THE BOOK</div>
        <div style={{ fontSize: 12, color: T.dim, marginTop: 6, lineHeight: 1.6 }}>Blackjack basic strategy · Bobby's Boardroom edition</div>
      </div>
    </Panel>
    <Panel title="WHAT DO I DO?" right="your hand vs the dealer">
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 10 }}>
        <label style={{ fontSize: 10, color: T.faint, letterSpacing: 1 }}>YOUR HAND
          <select aria-label="your hand" value={hand} onChange={e => setHand(e.target.value)} style={{ ...fieldStyle(), marginTop: 6, fontFamily: F.d, appearance: "auto" }}>{HAND_OPTS.map(o => <option key={o.v} value={o.v}>{o.t}</option>)}</select>
        </label>
        <div><div style={{ fontSize: 10, color: T.faint, letterSpacing: 1, marginBottom: 6 }}>DEALER SHOWS</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(5,minmax(0,1fr))", gap: 4 }}>{UP.map(u => <button key={u} onClick={() => setUp(u)} aria-pressed={up === u} style={{ padding: "9px 0", border: `1px solid ${up === u ? T.chrome : T.line}`, background: up === u ? "rgba(143,0,255,.3)" : "none", color: up === u ? "#fff" : T.dim, fontFamily: F.d, fontSize: 13, cursor: "pointer" }}>{u}</button>)}</div></div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 6 }}>{tog(das, setDas, "double after split")}{tog(sur, setSur, "surrender offered")}</div>
      </div>
      <div style={{ marginTop: 14, padding: "14px", textAlign: "center", border: `1px solid ${T.line}`, background: c.bg === BOOK_C.H.bg ? "rgba(143,0,255,.12)" : c.bg }}>
        <div style={{ fontFamily: F.d, fontSize: "clamp(20px,6vw,28px)", fontWeight: 900, letterSpacing: 2, color: c.bg === BOOK_C.H.bg ? "#fff" : c.fg }}>{call.act.toUpperCase()}</div>
        <div style={{ fontSize: 12, marginTop: 4, color: c.bg === BOOK_C.H.bg ? T.dim : c.fg }}>{h.t} vs {up}{call.note ? ` · ${call.note}` : ""}</div>
      </div>
    </Panel>
    <BookGrid title="HARD TOTALS" rows={HARD}/>
    <BookGrid title="SOFT TOTALS" rows={SOFT}/>
    <BookGrid title="PAIR SPLITTING" rows={PAIRS}/>
    <BookGrid title="SURRENDER" rows={SURRENDER}/>
    <Panel color={NEON.red}><div style={{ textAlign: "center", fontFamily: F.d, fontSize: "clamp(11px,3.4vw,14px)", letterSpacing: 2, color: "#fff", lineHeight: 1.5 }}>INSURANCE OR EVEN MONEY: DON'T TAKE</div></Panel>
    <Panel title="KEY">
      <div style={{ display: "grid", gap: 6 }}>{KEY.map(([k, d]) => <div key={k} style={{ display: "grid", gridTemplateColumns: "48px minmax(0,1fr)", gap: 10, alignItems: "center" }}>
        <span style={{ display: "flex", alignItems: "center", justifyContent: "center", height: 26, fontFamily: F.d, fontWeight: 700, fontSize: 12, background: BOOK_C[k].bg, color: BOOK_C[k].fg === "transparent" ? T.ink : BOOK_C[k].fg, border: `1px solid ${T.line}` }}>{k}</span>
        <span style={{ fontSize: 12, color: T.ink, lineHeight: 1.4 }}>{d}</span></div>)}</div>
    </Panel>
  </>;
}

// What each line maps to on Kalshi (or why it can't), from Kalshi's current markets
function useKalshiMap(kal, on, legs) {
  const [ev, setEv] = useState({}), [mk, setMk] = useState({});
  // a market picked straight from Kalshi's index: its own live quote, every 10 seconds
  const tickers = [...new Set(legs.filter(l => l && l.kalshi).map(l => l.ticker))], tkey = tickers.join(",");
  useEffect(() => {
    if (!kal || !on || !tickers.length) return;
    let alive = true;
    const pull = () => Promise.all(tickers.map(t => kalshiCall({ env: kal.env }, "GET", `markets/${encodeURIComponent(t)}`).then(j => [t, j.market || null]).catch(() => [t, null]))).then(r => alive && setMk(o => ({ ...o, ...Object.fromEntries(r) })));
    pull(); const iv = setInterval(pull, 10000);
    return () => { alive = false; clearInterval(iv); };
  }, [kal, on, tkey]);
  const need = [...new Set(legs.filter(l => l && !l.kalshi).flatMap(l => [seriesFor(l.sport, l.league, "ml"), l.market === "spread" || l.market === "total" ? seriesFor(l.sport, l.league, l.market) : null]).filter(Boolean))];
  const key = need.join(","), anyLive = legs.some(l => l && !l.kalshi && l.state === "in");   // a game in progress: live prices every 10 seconds
  useEffect(() => {
    if (!kal || !on || !need.length) return;
    let alive = true;
    Promise.all(need.map(s => kalshiEvents(kal.env, s).then(e => [s, e]))).then(r => alive && setEv(o => ({ ...o, ...Object.fromEntries(r) })));
    const t = setInterval(() => { need.forEach(s => delete _kx[`${kal.env}|${s}`]); Promise.all(need.map(s => kalshiEvents(kal.env, s).then(e => [s, e]))).then(r => alive && setEv(o => ({ ...o, ...Object.fromEntries(r) }))); }, anyLive ? 10000 : 60000);
    return () => { alive = false; clearInterval(t); };
  }, [kal, on, key, anyLive]);
  return legs.map(l => (!l ? null : l.kalshi ? (l.ticker in mk ? quoteMarket(mk[l.ticker], l) : { loading: true }) : need.every(s => s in ev) || [seriesFor(l.sport, l.league, "ml")].every(s => s in ev) ? mapLeg(l, ev) : { loading: true }));
}
function KalshiLine({ k, onLine }) {
  if (!k) return null;
  const box = c => ({ marginTop: 4, padding: "6px 10px", borderLeft: `2px solid ${c}`, background: `${c}10`, fontSize: 11, lineHeight: 1.5 });
  if (k.loading) return <div style={box(T.dim)}><span style={{ color: T.dim }}>Checking Kalshi…</span></div>;
  if (!k.ok) return <div style={box(NEON.gold)}>
    <span style={{ color: NEON.gold }}>Kalshi: {k.why}</span>
    {k.options?.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
      <span style={{ color: T.faint }}>use Kalshi's:</span>
      {k.options.map(o => <button key={o.line} onClick={() => onLine(o.line)} style={{ padding: "3px 8px", border: `1px solid ${NEON.gold}66`, background: "none", color: T.ink, fontFamily: F.m, fontSize: 11, cursor: "pointer", whiteSpace: "nowrap" }}>{o.text}</button>)}
    </div>}
  </div>;
  return <div style={box(NEON.teal)}>
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8 }}>
      <span style={{ color: T.ink, overflowWrap: "anywhere" }}>Kalshi: {k.label} · buy {k.side.toUpperCase()}</span>
      <span style={{ fontFamily: F.d, color: "#fff", whiteSpace: "nowrap" }}>{cents(k.price)} ({fmtAm(k.am)})</span>
    </div>
  </div>;
}

// The review step before anything is bought: exactly what goes to Kalshi, then the result
function KalshiReview({ kal, plan, stake, onDone, onCancel }) {
  const [st, setSt] = useState({ step: "review" }), cancelled = useRef(false);
  useEffect(() => () => { cancelled.current = true; }, []);
  const straight = plan.length === 1, k = plan[0].k, size = straight ? sizeOrder(stake, k.price) : null;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // the cash this buy needs, checked before anything is sent: where it sits and what has to move to the market's shard
  const need = straight ? Math.round(((size?.cost || 0) + (size?.fee || 0)) * 100) / 100 : stake;
  const [fund, setFund] = useState(null);
  useEffect(() => {
    if (!straight || !size) return;
    let on = true;
    setFund(null);
    kalshiFundingPlan(kal, k.ticker, need).then(p => on && setFund(p)).catch(e => on && setFund({ err: e.message }));
    return () => { on = false; };
  }, [k?.ticker, need, kal?.env]);
  const short = p => `Not enough cash in your Kalshi account: ${kalshiMoney(p.total)} available, this needs ${kalshiMoney(p.need)} with the fee. Nothing was bought.`;
  // fund the market's shard if needed (what the Kalshi app does on its own), then the order can go
  const fundFor = async (ticker, amount) => {
    const p = await kalshiFundingPlan(kal, ticker, amount);
    if (!p.covered) throw new Error(short(p));
    if (p.moves.length) {
      setSt({ step: "sending", what: `Moving ${kalshiMoney(p.moves.reduce((a, m) => a + m.amount, 0))} to Kalshi's ${shardName(p.shard)} shard…` });
      if (!(await kalshiMoveFunds(kal, p))) throw new Error("The cash move inside your Kalshi account hasn't landed yet. Nothing was bought. Try again in a few seconds.");
    }
  };
  const buyStraight = async () => {
    setSt({ step: "sending" });
    try {
      await fundFor(k.ticker, need);
      setSt({ step: "sending" });
      const yesPrice = k.side === "yes" ? k.price : 1 - k.price;
      const o = await kalshiCall(kal, "POST", "portfolio/events/orders", { ticker: k.ticker, side: k.side === "yes" ? "bid" : "ask", count: size.count.toFixed(2), price: yesPrice.toFixed(2), time_in_force: "fill_or_kill", self_trade_prevention_type: "taker_at_cross", client_order_id: crypto.randomUUID() });
      const filled = parseFloat(o.fill_count || "0");
      if (!(filled > 0)) { setSt({ step: "failed", msg: "The price moved before it filled, so nothing was bought. Review the new price and try again." }); return; }
      const avgYes = parseFloat(o.average_fill_price || yesPrice), paid0 = k.side === "yes" ? avgYes : 1 - avgYes;
      // the slip keeps what Kalshi actually filled and charged (fees included), read back from the fills
      const real = await kalshiFilled(kal, o.order_id, k.side), n = real?.count || filled, paid = real?.price || paid0;
      const cost = real ? real.total : Math.round((n * paid + feeEstimate(n, paid)) * 100) / 100;
      onDone({ cost, legOdds: [priceToAm(paid)], kalshi: { env: kal.env, dec: n / cost, orders: [{ ticker: k.ticker, side: k.side, count: n, price: paid, order_id: o.order_id, filled: n }] }, summary: `Bought ${n} ${k.side.toUpperCase()} at ${cents(paid)} on Kalshi for ${kalshiMoney(cost)} with the fee.` });
    } catch (e) { setSt({ step: "failed", msg: e.message }); }
  };
  // ---- combos: Kalshi prices them through market makers (an RFQ). The ask goes out as soon as this review opens and stays
  // open, re-reading the makers' quotes every second, so a live price is already there when you tap. One tap buys it.
  const live = useRef(null), buying = useRef(false), rfqRef = useRef(null);
  const [q, setQ] = useState(null), [waited, setWaited] = useState(0), [round, setRound] = useState(0), stepRef = useRef("review");
  stepRef.current = st.step;
  useEffect(() => {
    if (straight) return;
    let alive = true, fails = 0;
    const t0 = Date.now();
    (async () => {
      try {
        const colls = await kalshiCall({ env: kal.env }, "GET", "multivariate_event_collections?status=open&limit=200").then(j => j.multivariate_contracts || j.multivariate_event_collections || []);
        const c = comboCollection(colls, plan.map(p => p.k));
        if (!c) { alive && setSt({ step: "failed", msg: "Kalshi doesn't offer this combination as a combo (some legs can't be combined). Nothing was bought." }); return; }
        const made = await kalshiCall(kal, "POST", `multivariate_event_collections/${c.collection_ticker}`, { selected_markets: plan.map(p => ({ event_ticker: p.k.event_ticker, market_ticker: p.k.ticker, side: p.k.side })) });
        let n = 0;
        while (alive && !cancelled.current && stepRef.current !== "failed") {
          if (!buying.current) {
            try {
              if (!rfqRef.current) rfqRef.current = (await kalshiCall(kal, "POST", "communications/rfqs", { market_ticker: made.market_ticker, target_cost_dollars: stake.toFixed(2), rest_remainder: false, replace_existing: true })).id;
              const best = bestComboQuote((await kalshiCall(kal, "GET", quotesPath(rfqRef.current))).quotes);
              live.current = best ? { best, rfq: rfqRef.current, market: made.market_ticker, coll: c.collection_ticker } : null;
              if (alive) { setQ(live.current); setWaited(Math.round((Date.now() - t0) / 1000)); }
              // every few seconds: is the ask still open on Kalshi? if it expired, ask again
              if (++n % 8 === 0) { const r = await kalshiCall(kal, "GET", `communications/rfqs/${rfqRef.current}`).catch(() => null); if (r && (r.rfq?.status || r.status) && (r.rfq?.status || r.status) !== "open") rfqRef.current = null; }
              fails = 0;
            } catch (e) {
              // a real error from Kalshi is shown, never quietly read as "no quotes"
              if (++fails >= 3) { if (alive) setSt({ step: "failed", msg: `Kalshi: ${e.message} Nothing was bought.` }); return; }
              rfqRef.current = null;
            }
          }
          await sleep(1000);
        }
      } catch (e) { if (alive) setSt({ step: "failed", msg: e.message }); }
    })();
    return () => { alive = false; if (rfqRef.current && !buying.current) kalshiCall(kal, "DELETE", `communications/rfqs/${rfqRef.current}`).catch(() => {}); };
  }, [round]);
  // one tap: buy the live quote; if a maker backs out in the 3-second window, take the next one at that price or better
  const buyCombo = async () => {
    const want = live.current;
    if (!want || comboCost(want.best, stake)?.over) return;
    const cap = want.best.price, tried = new Set();
    buying.current = true; setSt({ step: "accepting" });
    try {
      await fundFor(want.market, stake);                                                          // combos trade on their own shard
      setSt({ step: "accepting" });
      const t0 = Date.now();
      let pick = want.best, rfq = want.rfq;
      while (Date.now() - t0 < 20000) {
        if (!pick) {
          await sleep(500);
          rfq = rfqRef.current || rfq;
          pick = bestComboQuote((await kalshiCall(kal, "GET", quotesPath(rfq)).catch(() => ({ quotes: [] }))).quotes, { maxPrice: cap, skip: tried });
          if (pick && comboCost(pick, stake)?.over) { tried.add(pick.quote.id); pick = null; }       // never more than the slip says
          continue;
        }
        tried.add(pick.quote.id);
        const ok = await kalshiCall(kal, "PUT", `communications/rfqs/${rfq}/quotes/${pick.quote.id}/accept`, { accepted_side: "no" }).then(() => true).catch(() => false);   // the maker's NO side = buying YES
        const s0 = Date.now();
        while (ok && Date.now() - s0 < 6000) {                                                    // combos: 3s for the maker to confirm, 1s to execute
          await sleep(600);
          const mine = ((await kalshiCall(kal, "GET", quotesPath(rfq)).catch(() => ({ quotes: [] }))).quotes || []).find(x => x.id === pick.quote.id);
          if (mine?.status === "executed") {
            // the slip keeps what Kalshi actually filled and charged (fees included): the fills for this buy's own order.
            // If Kalshi doesn't list them yet, the size of the side that was bought (the maker's NO side), never the other.
            const qPrice = 1 - parseFloat(mine.no_bid_dollars || pick.quote.no_bid_dollars);
            const real = await kalshiFilled(kal, mine.rfq_creator_order_id, "yes");
            const nC = real?.count || buyYesContracts(mine) || pick.contracts || comboCost({ price: qPrice }, stake)?.contracts || 0, price = real?.price || qPrice;
            const cost = real ? real.total : Math.round((nC * price + feeEstimate(nC, price)) * 100) / 100;
            rfqRef.current = null;
            onDone({ cost, legOdds: plan.map(p => p.k.am), kalshi: { env: kal.env, dec: nC / cost, orders: [], combo: { market_ticker: want.market, collection: want.coll, rfq_id: rfq, quote_id: mine.id, price, contracts: nC } }, summary: `Combo bought on Kalshi: ${nC} YES at ${cents(price)} for ${kalshiMoney(cost)} with the fee. Pays ${kalshiMoney(nC)} if every leg wins.` });
            return;
          }
          if (!mine || mine.status === "cancelled") break;
        }
        pick = null;
      }
      setSt({ step: "review", note: `No maker would fill it at ${cents(cap)} or better just now, so nothing was bought. The live price is below.` });
    } catch (e) { setSt({ step: "failed", msg: e.message }); }
    finally { buying.current = false; }
  };
  const cc = q ? comboCost(q.best, stake) : null;
  const row = (a, b, c) => <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 10, padding: "5px 0", borderTop: `1px solid ${T.line}`, fontSize: 12 }}><span style={{ color: T.dim }}>{a}</span><span style={{ fontFamily: F.d, color: c || T.ink, textAlign: "right" }}>{b}</span></div>;
  const big = (on, txt, fn, c = T.chrome) => <button onClick={fn} disabled={!on} style={{ width: "100%", marginTop: 10, padding: 13, border: `1px solid ${on ? c : T.line}`, background: on ? `${c}33` : "none", color: on ? "#fff" : T.faint, fontFamily: F.d, fontSize: 12, letterSpacing: 2, cursor: on ? "pointer" : "not-allowed" }}>{txt}</button>;
  return <div style={{ marginTop: 12, border: `1px solid ${NEON.teal}88`, background: "rgba(23,242,208,.05)", padding: 12 }}>
    <div style={{ fontFamily: F.d, fontSize: 11, letterSpacing: 2, color: NEON.teal }}>REVIEW · KALSHI {kal.env === "demo" ? "DEMO" : "LIVE"}</div>
    <div style={{ marginTop: 8 }}>{plan.map((p, i) => <div key={i} style={{ fontSize: 12, color: T.ink, padding: "3px 0", overflowWrap: "anywhere" }}>{plan.length > 1 ? `${i + 1}. ` : ""}{p.k.label} · {p.k.side.toUpperCase()} {cents(p.k.price)}</div>)}</div>
    {straight && size && <div style={{ marginTop: 8 }}>
      {row("Contracts", size.count.toFixed(2))}{row("Price", `${cents(k.price)} (${fmtAm(k.am)})`)}{row("Cost", kalshiMoney(size.cost))}{row("Kalshi fee (est.)", kalshiMoney(size.fee))}{row("Pays if it wins", kalshiMoney(size.payout), NEON.green)}
      {row("Your Kalshi cash", !fund ? "checking…" : fund.err ? "couldn't check" : kalshiMoney(fund.total), fund && !fund.err && !fund.covered ? NEON.red : undefined)}
      {fund && !fund.err && fund.covered && fund.moves.length > 0 && <div style={{ fontSize: 11, color: T.dim, lineHeight: 1.6, marginTop: 6 }}>This market trades on Kalshi's {shardName(fund.shard)} shard, which holds {kalshiMoney(fund.here)} of your cash. The slip moves {kalshiMoney(fund.moves.reduce((a, m) => a + m.amount, 0))} there first, inside your Kalshi account (the Kalshi app does this on its own), then buys.</div>}
      {fund && !fund.err && !fund.covered && <div style={{ marginTop: 8, padding: "10px 12px", border: "1px solid #FF335566", background: "rgba(255,51,85,.08)", fontSize: 12, color: "#FF8095", lineHeight: 1.5 }}>Not enough cash in your Kalshi account: {kalshiMoney(fund.total)} available, this needs {kalshiMoney(fund.need)} with the fee.</div>}
    </div>}
    {!straight && (st.step === "review" || st.step === "accepting") && <div style={{ marginTop: 8 }}>
      {row("Combo price", q ? `${cents(q.best.price)} (${fmtAm(q.best.am)})` : "asking Kalshi…", q ? undefined : T.dim)}{row("Contracts", cc ? `${cc.est ? "about " : ""}${cc.contracts.toFixed(2)}` : "—")}{row("Cost", cc ? kalshiMoney(cc.cost) : "—")}{row("Kalshi fee (est.)", cc ? kalshiMoney(cc.fee) : "—")}{row("You pay", cc ? kalshiMoney(cc.total) : "—", cc?.over ? NEON.red : "#fff")}{row("Pays if every leg wins", cc ? kalshiMoney(cc.payout) : "—", NEON.green)}
      {cc?.over && <div style={{ marginTop: 8, padding: "10px 12px", border: "1px solid #FF335566", background: "rgba(255,51,85,.08)", fontSize: 12, color: "#FF8095", lineHeight: 1.5 }}>Kalshi's quote would cost {kalshiMoney(cc.total)}, more than the {kalshiMoney(stake)} on this slip, so it can't be bought. Still asking for one that fits.</div>}
      {cc?.short && <div style={{ fontSize: 12, color: NEON.gold, marginTop: 6, lineHeight: 1.5 }}>Kalshi's quote covers {kalshiMoney(cc.total)} of the {kalshiMoney(stake)} on this slip. Confirming buys {kalshiMoney(cc.total)}.</div>}
      <div style={{ fontSize: 11, color: T.faint, marginTop: 6, lineHeight: 1.5 }}>{q ? `Live from Kalshi's market makers, refreshed every second. The slip records what Kalshi actually fills, read back from your account.` : waited >= 15 ? "No Kalshi market maker has priced this combo yet. Still asking every second; nothing is bought until you confirm." : "Kalshi prices combos through market makers. Getting the price…"}</div>
      {st.note && <div style={{ fontSize: 12, color: NEON.gold, marginTop: 6, lineHeight: 1.5 }}>{st.note}</div>}
    </div>}
    {st.step === "failed" && <div style={{ marginTop: 10, padding: "10px 12px", border: "1px solid #FF335566", background: "rgba(255,51,85,.08)", fontSize: 12, color: "#FF8095", lineHeight: 1.5 }}>{st.msg}</div>}
    {st.step === "sending" && st.what && <div style={{ fontSize: 12, color: T.dim, marginTop: 8 }}>{st.what}</div>}
    {straight && (st.step === "review" || st.step === "sending") && big(st.step === "review" && !(fund && !fund.err && !fund.covered), st.step === "sending" ? "SENDING TO KALSHI…" : `CONFIRM: BUY ON KALSHI FOR ${kalshiMoney(need)}`, buyStraight, NEON.teal)}
    {!straight && (st.step === "review" || st.step === "accepting") && big(st.step === "review" && !!cc && !cc.over, st.step === "accepting" ? "BUYING ON KALSHI…" : cc ? `CONFIRM: BUY THE COMBO FOR ${kalshiMoney(cc.total)}` : "GETTING KALSHI'S PRICE…", buyCombo, NEON.teal)}
    {st.step === "failed" && big(true, "TRY AGAIN", () => { rfqRef.current = null; setQ(null); setSt({ step: "review" }); setRound(r => r + 1); })}
    <button onClick={onCancel} disabled={st.step === "sending" || st.step === "accepting"} style={{ width: "100%", marginTop: 8, padding: 10, border: `1px solid ${T.line}`, background: "none", color: T.dim, fontFamily: F.d, fontSize: 11, letterSpacing: 2, cursor: "pointer" }}>CANCEL</button>
  </div>;
}

// under each line: which game it matched (or why it didn't), and other games it could mean
function PickMatch({ x, onChoose, fmt = "am", toK = false }) {
  if (x.empty) return null;
  const box = c => ({ marginTop: 6, padding: "7px 10px", borderLeft: `2px solid ${c}`, background: `${c}12`, fontSize: 11, lineHeight: 1.5, color: T.ink });
  if (x.res.status === "loading") return <div style={box(T.dim)}><span style={{ color: T.dim }}>Loading today's games…</span></div>;
  if (!x.leg) {
    const opts = [...(x.res.leg ? [x.res.leg] : []), ...(x.res.others || [])];
    if (!opts.length) return <div style={box(NEON.red)}><span style={{ color: "#FF8095" }}>{x.res.status === "empty" ? "Type a team or player and a bet." : "Nothing matches that today, tomorrow or on Kalshi. Try the team's or player's name, city or abbreviation."}</span></div>;
    return <div style={box(T.chrome)}>
      <div style={{ color: T.ink, marginBottom: 6 }}>Tap your pick to put it on this line:</div>
      <div style={{ display: "grid", gap: 6 }}>
        {opts.map(o => { const kx = !!o.kalshi, started = !kx && o.state !== "pre";
          return <button key={`${o.sport}${o.eventId}${o.side}${o.market}`} onClick={() => onChoose(o)} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8, width: "100%", padding: "8px 10px", border: `1px solid ${T.line}`, background: "rgba(14,4,26,.6)", color: T.ink, fontFamily: F.m, fontSize: 11, textAlign: "left", cursor: "pointer", lineHeight: 1.45 }}>
            <span style={{ minWidth: 0, overflowWrap: "anywhere" }}><span style={{ color: "#fff", fontWeight: 700 }}>{legLabel(o)}</span><br/><span style={{ color: T.dim }}>{gameTxt(o)} · {kx ? "on Kalshi" : o.state === "in" ? "LIVE" : o.state === "post" ? "over" : whenTxt(o.date)}</span></span>
            <span style={{ color: started ? NEON.gold : T.dim, whiteSpace: "nowrap" }}>{kx ? `Kalshi · ${SPORT_CFG[o.sport]?.label || o.sport}` : SPORT_CFG[o.sport]?.label || o.sport}</span>
          </button>; })}
      </div>
    </div>;
  }
  const l = x.leg, kx = !!l.kalshi, live = !kx && l.state === "in", over = !kx && l.state === "post", bettable = kx ? toK : l.state === "pre" || (live && toK);
  // the other matches for what was typed: the typed match itself when another was chosen, never the one now in the line
  const same = (a, b) => a.sport === b.sport && String(a.eventId) === String(b.eventId) && a.side === b.side && a.market === b.market;
  const others = [...(x.res.leg && !same(x.res.leg, l) ? [x.res.leg] : []), ...(x.res.others || []).filter(o => !same(o, l) && !(x.res.leg && same(o, x.res.leg)))];
  const c = bettable ? NEON.green : live ? NEON.gold : NEON.red;
  return <div style={box(c)}>
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8 }}>
      <span style={{ color: bettable ? NEON.green : "#fff", fontWeight: bettable ? 700 : 400, overflowWrap: "anywhere" }}>{bettable ? "✓ " : live ? "● " : "✗ "}{legLabel(l)}</span>
      <span style={{ color: T.dim, whiteSpace: "nowrap" }}>{kx ? `Kalshi · ${SPORT_CFG[l.sport]?.label || l.sport}` : SPORT_CFG[l.sport]?.label || l.sport}</span>
    </div>
    <div style={{ color: T.dim, overflowWrap: "anywhere" }}>{gameTxt(l)} · {kx ? (toK ? <span style={{ color: NEON.teal }}>on Kalshi, live or upcoming{l.date ? ` · closes ${whenTxt(l.date)}` : ""}</span> : "a Kalshi market: turn on Send to Kalshi to bet it") : over ? "this game is over" : live ? (toK ? <span style={{ color: NEON.red }}>● LIVE: bet it now at Kalshi's live price</span> : "live: turn on Send to Kalshi to bet it live") : whenTxt(l.date)}</div>
    {x.l.odds && x.odds == null && <div style={{ color: "#FF8095" }}>{fmt === "pct" ? "Use a percentage from 1 to 99, like 54." : "Odds look like -110 or +150."}</div>}
    {!x.l.odds && !kx && <div style={{ color: T.dim }}>Add the odds on the right.</div>}
    {!x.l.choice && others.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
      <span style={{ color: T.faint }}>or:</span>
      {others.map(o => <button key={`${o.sport}${o.eventId}${o.side}`} onClick={() => onChoose(o)} style={{ ...oneLine, maxWidth: "100%", padding: "3px 8px", border: `1px solid ${T.line}`, background: "none", color: T.dim, fontFamily: F.m, fontSize: 11, cursor: "pointer" }}>{legLabel(o)} · {o.kalshi ? `Kalshi · ${o.title}` : SPORT_CFG[o.sport]?.label}</button>)}
    </div>}
  </div>;
}

// ---------- a bettor's page: numbers, then every slip ----------
// ---------- an outside ticket: a sportsbook slip (FanDuel, DraftKings...) from a screenshot ----------
// The screenshot is read on this device (Tesseract text recognition, loaded on first use; the picture never leaves the
// phone), turned into a draft (src/ticket.js), and every leg is checked against the board before it's saved. It then
// tracks, grades and can be tailed like any ticket; player props grade from the box score.
let _tess = null;
const loadTesseract = () => _tess || (_tess = new Promise((ok, no) => {
  if (window.Tesseract) return ok(window.Tesseract);
  const sc = document.createElement("script"); sc.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js"; sc.async = true;
  sc.onload = () => (window.Tesseract ? ok(window.Tesseract) : no(new Error("The text reader didn't load.")));
  sc.onerror = () => { _tess = null; no(new Error("Couldn't load the text reader. Check the connection and try again.")); };
  document.head.appendChild(sc);
}));
// dark-mode screenshots read far better inverted, and small ones upscaled: black text on white, about 1400px wide
async function prepShot(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("That file isn't a picture this browser can read.")); i.src = url; });
    const k = Math.min(3, Math.max(1, 1400 / img.naturalWidth)), w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
    const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); x.drawImage(img, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h), px = d.data; let sum = 0;
    for (let i = 0; i < px.length; i += 4) { const g = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]; px[i] = px[i + 1] = px[i + 2] = g; sum += g; }
    if (sum / (px.length / 4) < 128) for (let i = 0; i < px.length; i += 4) px[i] = px[i + 1] = px[i + 2] = 255 - px[i];
    x.putImageData(d, 0, 0);
    return c;
  } finally { URL.revokeObjectURL(url); }
}
// a draft leg -> the board's game and bet (null until it matches)
function matchOutsideLeg(L, rows) {
  if (!rows?.length) return null;
  const gameOf = q => { const r = q ? resolvePick({ market: "total", side: "over", line: 1, q: String(q).toLowerCase().replace(/\s(@|vs\.?|v\.?|at)\s/, " / ") }, rows) : null; return r?.leg || null; };
  if (L.kind === "prop") { const g = gameOf(L.game || L.matchup); return g ? { ...g, market: "prop", side: L.prop.side, line: L.prop.line == null || L.prop.line === "" ? null : Number(L.prop.line), prop: { ...L.prop, line: L.prop.line == null || L.prop.line === "" ? null : Number(L.prop.line) } } : null; }
  const r = resolvePick(parsePick(L.text), rows); if (!r.leg) return null;
  const all = [r.leg, ...(r.others || [])].filter(x => !x.kalshi), g = L.matchup ? gameOf(L.matchup) : null;
  return (g && all.find(x => String(x.eventId) === String(g.eventId) && x.sport === g.sport)) || all[0];
}
function OutsideTicket({ onSaved }) {
  const [open, setOpen] = useState(false), [stage, setStage] = useState(null), [err, setErr] = useState(null), [busy, setBusy] = useState(false);
  const [t, setT] = useState(null), [rows, setRows] = useState(null), [rawText, setRawText] = useState("");
  useEffect(() => { if (open && !rows) loadBetRows().then(b => setRows(b.rows || [])).catch(() => setRows([])); }, [open]);
  const read = async file => {
    setErr(null); setT(null); setStage("Getting the text reader…");
    try {
      const [T0, cv] = await Promise.all([loadTesseract(), prepShot(file)]);
      setStage("Reading the ticket…");
      const res = await T0.recognize(cv, "eng", { logger: m => m.status === "recognizing text" && setStage(`Reading the ticket… ${Math.round((m.progress || 0) * 100)}%`) });
      const text = res?.data?.text || ""; setRawText(text);
      const d = parseTicket(text);
      setT({ book: d.book, stake: d.stake != null ? String(d.stake) : "", payout: d.payout != null ? String(d.payout) : "", sgp: d.sgp, fee: d.fee != null ? String(d.fee) : "", protect: !!d.protect, listed: d.listed ?? null, legs: d.legs.length ? d.legs.map((l, i) => ({ id: i + 1, ...l, game: l.matchup || "", odds: l.odds != null ? fmtAm(l.odds) : "" })) : [{ id: 1, kind: "team", text: "", odds: "" }] });
      setStage(d.legs.length ? null : "Couldn't find the picks on it: type them in below.");
    } catch (e) { setErr(e.message || String(e)); setStage(null); }
  };
  const legs = t ? t.legs.map(L => ({ L, m: matchOutsideLeg(L, rows) })) : [];
  const setLeg = (id, f) => setT(x => ({ ...x, legs: x.legs.map(l => (l.id === id ? { ...l, ...f } : l)) }));
  const stakeN = Number(t?.stake), payN = Number(t?.payout);
  const dec = stakeN > 0 && payN > stakeN ? payN / stakeN : null;
  const ready = t && stakeN > 0 && legs.length && legs.every(x => x.m && (dec || readOdds(x.L.odds) != null) && (x.L.kind !== "prop" || (x.L.prop.player && x.L.prop.stat && (x.L.prop.line !== "" && x.L.prop.line != null || PROP_STATS[x.L.prop.stat]?.yes || x.L.prop.stat === "other"))));
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      const body = { stake: stakeN, outside: { book: t.book, dec, payout: payN || null, sgp: !!t.sgp, ...(Number(t.fee) > 0 ? { fee: Number(t.fee) } : {}), ...(t.protect ? { protect: true } : {}), ...(t.listed != null ? { listed: t.listed } : {}) }, legs: legs.map(({ L, m }) => ({ pick: L.kind === "prop" ? `${L.prop.player} ${L.prop.stat}` : L.text, sport: m.sport, league: m.league, eventId: m.eventId, date: m.date, market: m.market, side: m.side, line: m.line, odds: L.odds ? readOdds(L.odds) : "", ...(m.prop ? { prop: m.prop } : {}) })) };
      await api("POST", "slips", body);
      setT(null); setOpen(false); setRawText(""); onSaved && onSaved(`${t.book} ticket added: it's tracked, graded and tailable like any other.`);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const small = { ...fieldStyle(), padding: "8px 9px", fontSize: 13 };
  if (!open) return <button onClick={() => setOpen(true)} style={{ ...btnStyle(), marginTop: 14, width: "100%", borderColor: NEON.gold, color: NEON.gold, background: "rgba(255,194,38,.08)" }}>＋ ADD AN OUTSIDE TICKET (SCREENSHOT)</button>;
  return <Panel title="OUTSIDE TICKET" right={<button onClick={() => { setOpen(false); setT(null); setErr(null); setStage(null); }} style={{ background: "none", border: `1px solid ${T.line}`, color: T.dim, fontFamily: F.m, fontSize: 11, padding: "4px 9px", cursor: "pointer" }}>close</button>} color={NEON.gold}>
    <div style={{ fontSize: 12, color: T.dim, lineHeight: 1.6 }}>A ticket from FanDuel, DraftKings or any book: upload the screenshot, check each pick, save. It's read on this phone (the picture isn't uploaded), and then it tracks, grades and can be tailed like a Kalshi ticket.</div>
    <label style={{ display: "block", marginTop: 10, padding: "12px", border: `1px dashed ${NEON.gold}88`, textAlign: "center", cursor: "pointer", fontFamily: F.d, fontSize: 11, letterSpacing: 1.5, color: NEON.gold }}>
      {t ? "READ ANOTHER SCREENSHOT" : "CHOOSE THE SCREENSHOT"}
      <input type="file" accept="image/*" onChange={e => { const f = e.target.files?.[0]; if (f) read(f); e.target.value = ""; }} style={{ display: "none" }}/>
    </label>
    {!t && <button onClick={() => setT({ book: "FanDuel", stake: "", payout: "", sgp: false, legs: [{ id: 1, kind: "team", text: "", odds: "" }] })} style={{ ...btnStyle(), marginTop: 8, width: "100%" }}>OR TYPE IT IN</button>}
    {stage && <div style={{ marginTop: 10, fontSize: 12, color: T.chrome }}>{stage}</div>}
    {err && <div style={{ marginTop: 10, fontSize: 12, color: "#FF8095", overflowWrap: "anywhere" }}>{err}</div>}
    {t && <div style={{ marginTop: 12 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,130px),1fr))", gap: 8 }}>
        <label style={{ fontSize: 10, color: T.faint, letterSpacing: 1 }}>BOOK<select value={t.book} onChange={e => setT({ ...t, book: e.target.value })} style={{ ...small, marginTop: 3 }}>{OUT_BOOKS.map(b => <option key={b}>{b}</option>)}</select></label>
        <label style={{ fontSize: 10, color: T.faint, letterSpacing: 1 }}>BET ($)<input inputMode="decimal" value={t.stake} onChange={e => setT({ ...t, stake: e.target.value })} placeholder="10.00" style={{ ...small, marginTop: 3 }}/></label>
        <label style={{ fontSize: 10, color: T.faint, letterSpacing: 1 }}>TOTAL PAYOUT ($)<input inputMode="decimal" value={t.payout} onChange={e => setT({ ...t, payout: e.target.value })} placeholder="stake + winnings" style={{ ...small, marginTop: 3 }}/></label>
      </div>
      <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8, fontSize: 12, color: T.dim }}><input type="checkbox" checked={!!t.sgp} onChange={e => setT({ ...t, sgp: e.target.checked })}/> Same-game parlay (priced by the payout, not the legs)</label>
      {dec && <div style={{ fontSize: 11, color: T.faint, marginTop: 4, lineHeight: 1.5 }}>Ticket price {fmtAm(dec >= 2 ? Math.round((dec - 1) * 100) : Math.round(-100 / (dec - 1)))} from the payout{t.listed != null ? ` (boosted from ${fmtAm(t.listed)})` : ""}.</div>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,130px),1fr))", gap: 8, marginTop: 8 }}>
        <label style={{ fontSize: 10, color: T.faint, letterSpacing: 1 }}>FEE ON TOP ($)<input inputMode="decimal" value={t.fee || ""} onChange={e => setT({ ...t, fee: e.target.value })} placeholder="0 (e.g. Bet Protect)" style={{ ...small, marginTop: 3 }}/></label>
        <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12, color: T.dim, alignSelf: "end", paddingBottom: 8 }}><input type="checkbox" checked={!!t.protect} onChange={e => setT({ ...t, protect: e.target.checked })}/> Bet Protect</label>
      </div>
      {(Number(t.fee) > 0 || t.protect) && <div style={{ fontSize: 10.5, color: T.faint, marginTop: 4, lineHeight: 1.5 }}>{Number(t.fee) > 0 ? `Total charged ${cash(stakeN + Number(t.fee))}: the ${cash(Number(t.fee))} fee is counted as part of the bet (a win nets ${payN ? cash(payN - stakeN - Number(t.fee)) : "the payout less the bet and fee"}, a loss costs ${cash(stakeN + Number(t.fee))}). ` : ""}{t.protect ? "Bet Protect: if just one leg misses, the book returns the bet as a bonus bet. That's noted on the ticket, not counted as cash." : ""}</div>}
      {legs.map(({ L, m }, i) => <div key={L.id} style={{ marginTop: 10, padding: "10px", border: `1px solid ${m ? T.line : NEON.red + "88"}`, background: "rgba(9,2,17,.45)" }}>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto auto", gap: 6, alignItems: "center" }}>
          <span style={{ fontSize: 10, color: T.faint, letterSpacing: 1 }}>PICK {i + 1}</span>
          <select aria-label="kind of pick" value={L.kind} onChange={e => setLeg(L.id, e.target.value === "prop" ? { kind: "prop", prop: L.prop || { player: "", stat: "points", side: "over", line: "" }, game: L.game || L.matchup || "" } : { kind: "team" })} style={{ ...small, width: "auto", padding: "4px 6px", fontSize: 11 }}><option value="team">Game line</option><option value="prop">Player prop</option></select>
          <button aria-label="remove pick" onClick={() => setT({ ...t, legs: t.legs.filter(x => x.id !== L.id) })} style={{ background: "none", border: `1px solid ${T.line}`, color: T.dim, fontSize: 11, padding: "4px 8px", cursor: "pointer" }}>✕</button>
        </div>
        {L.kind === "team" ? <input aria-label="the pick" value={L.text} onChange={e => setLeg(L.id, { text: e.target.value })} placeholder="Chiefs -3.5 · Lakers ML · Bills/Chiefs over 47.5" style={{ ...small, marginTop: 6 }}/>
          : <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,120px),1fr))", gap: 6, marginTop: 6 }}>
            <input aria-label="the game" value={L.game || ""} onChange={e => setLeg(L.id, { game: e.target.value })} placeholder="the game: Knicks @ Heat" style={{ ...small, gridColumn: "1 / -1" }}/>
            <input aria-label="player" value={L.prop.player} onChange={e => setLeg(L.id, { prop: { ...L.prop, player: e.target.value } })} placeholder="player" style={small}/>
            <select aria-label="stat" value={L.prop.stat} onChange={e => setLeg(L.id, { prop: { ...L.prop, stat: e.target.value, side: PROP_STATS[e.target.value]?.yes ? "yes" : (L.prop.side === "yes" || L.prop.side === "no" ? "over" : L.prop.side) } })} style={small}>{(m ? statsFor(m.sport) : Object.keys(STAT_NAME)).map(k => <option key={k} value={k}>{STAT_NAME[k]}</option>)}</select>
            <select aria-label="over or under" value={L.prop.side} onChange={e => setLeg(L.id, { prop: { ...L.prop, side: e.target.value } })} style={small}>{(PROP_STATS[L.prop.stat]?.yes || L.prop.stat === "other" ? ["yes", "no", "over", "under"] : ["over", "under"]).map(x => <option key={x} value={x}>{x}</option>)}</select>
            <input aria-label="line" inputMode="decimal" value={L.prop.line ?? ""} onChange={e => setLeg(L.id, { prop: { ...L.prop, line: e.target.value } })} placeholder={PROP_STATS[L.prop.stat]?.yes ? "line (none = 1+)" : "line"} style={small}/>
          </div>}
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 92px", gap: 6, marginTop: 6, alignItems: "center" }}>
          <span style={{ fontSize: 11, color: m ? NEON.green : "#FF8095", overflowWrap: "anywhere" }}>{m ? `✓ ${legLabel(m)} · ${m.away?.name || ""} @ ${m.home?.name || ""}${m.state && m.state !== "pre" ? " · started" : ""}` : rows ? (L.kind === "prop" ? "Type the game (teams) so it can be found on the board." : "Not found on today's board: check the team and the line.") : "Loading the board…"}</span>
          <input aria-label="odds" value={L.odds} onChange={e => setLeg(L.id, { odds: e.target.value })} placeholder={dec ? "odds (opt.)" : "odds"} style={{ ...small, textAlign: "right" }}/>
        </div>
      </div>)}
      <button onClick={() => setT({ ...t, legs: [...t.legs, { id: Math.max(0, ...t.legs.map(l => l.id)) + 1, kind: "team", text: "", odds: "" }] })} style={{ ...btnStyle(), marginTop: 10, width: "100%" }}>＋ ANOTHER PICK</button>
      <button onClick={save} disabled={!ready || busy} style={{ ...btnStyle(!!ready && !busy), marginTop: 10, width: "100%", padding: "12px" }}>{busy ? "SAVING…" : ready ? "SAVE THE TICKET" : "CHECK EACH PICK ABOVE"}</button>
      <div style={{ fontSize: 10.5, color: T.faint, marginTop: 6, lineHeight: 1.5 }}>A ticket saved after its game started still counts. Player props grade from the box score; one it can't read (a double-double, a first scorer) you settle yourself on the ticket. You can take a ticket back for 15 minutes after saving it.</div>
      {rawText && <details style={{ marginTop: 8 }}><summary style={{ fontSize: 11, color: T.dim, cursor: "pointer" }}>What the reader saw</summary><pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: 11, color: T.faint, margin: "6px 0 0" }}>{rawText}</pre></details>}
    </div>}
  </Panel>;
}
function Bettor({ path, mine = false, onChange, onBackBoard, backLabel = "LEADERBOARD", username, onRenamed, kal = null, onCashed }) {
  const [d, setD] = useState(null), [err, setErr] = useState(null), [rename, setRename] = useState(false);
  const load = () => api("GET", path).then(setD).catch(e => setErr(e.message));
  const { gameOf, isLiveNow, track } = useLegTrack(d?.slips, mine && !!d?.slips?.some(x => x.status === "pending"));
  useEffect(() => { load(); }, [path]);
  if (err) return <Panel color={NEON.red}><div style={{ fontSize: 13, color: "#FF8095" }}>{err}</div></Panel>;
  if (!d) return <Panel><div style={{ fontSize: 12, color: T.dim }}>Grading and loading…</div></Panel>;
  const s = d.stats;
  return <>
    {onBackBoard && <button onClick={onBackBoard} style={{ ...btnStyle(), marginTop: 14 }}>◂ {backLabel}</button>}
    {rename && <UsernamePanel current={username} onDone={u => { setRename(false); onRenamed && onRenamed(u); }}/>}
    <Panel title={mine ? "MY NUMBERS" : d.username.toUpperCase()} right={mine ? <button onClick={() => setRename(!rename)} style={{ background: "none", border: "none", color: T.dim, fontFamily: F.m, fontSize: 11, cursor: "pointer", padding: 0, textDecoration: "underline" }}>{d.username} · change</button> : `${s.pending} pending`}>
      <StatGrid s={s}/>
      {Object.keys(s.bySport).length > 0 && <div style={{ marginTop: 12, display: "flex", flexWrap: "wrap", gap: 6 }}>
        {Object.entries(s.bySport).map(([sp, b]) => <span key={sp} style={{ padding: "4px 8px", border: `1px solid ${T.line}`, fontSize: 11, color: T.dim, whiteSpace: "nowrap" }}>{SPORT_CFG[sp]?.label || sp} <b style={{ color: T.ink }}>{b.W}-{b.L}</b> <span style={{ color: b.net >= 0 ? NEON.green : NEON.red }}>{sCash(b.net)}</span></span>)}
      </div>}
    </Panel>
    {mine && <OutsideTicket onSaved={m => { load(); onChange && onChange(); onCashed && onCashed(m); }}/>}
    <Panel title={mine ? "MY SLIPS" : "SLIPS"} right={`${d.slips.length} total`}>
      {!d.slips.length && <div style={{ fontSize: 12, color: T.dim }}>{mine ? "No slips yet. Add one on NEW SLIP." : "No slips yet."}</div>}
      {d.slips.map(sl => <SlipCard key={sl.id} sl={sl} canTakeBack={mine} track={mine && isLiveNow(sl) ? track : null} gameOfLeg={mine ? gameOf : null} onSettle={mine && sl.outside ? async (i, res) => { try { await api("POST", `slips/${sl.id}/legs/${i}`, { res }); load(); onChange && onChange(); } catch (e) { setErr(e.message); } } : null} foot={mine && sl.status === "pending" && sl.kalshi ? <CashOut sl={sl} kal={kal} onCashed={m => { onCashed && onCashed(m); load(); onChange && onChange(); }}/> : null} onTakeBack={async () => { try { await api("DELETE", `slips/${sl.id}`); load(); onChange && onChange(); } catch (e) { setErr(e.message); } }}/>)}
    </Panel>
  </>;
}
function StatGrid({ s }) {
  const cells = [["RECORD", `${s.W}-${s.L}${s.P ? `-${s.P}` : ""}`, T.ink], ["WIN %", pctTxt(s.pct), T.ink], ["NET", sCash(s.net), s.net > 0 ? NEON.green : s.net < 0 ? NEON.red : T.ink],
    ["WON", cash(s.won), NEON.green], ["STAKED", cash(s.staked), T.ink], ["ROI", s.roi == null ? "–" : `${s.roi > 0 ? "+" : ""}${(s.roi * 100).toFixed(1)}%`, T.ink],
    ["STREAK", s.streak || "–", s.streak?.[0] === "W" ? NEON.green : s.streak?.[0] === "L" ? NEON.red : T.ink], ["BEST WIN", s.best ? cash(s.best.profit) : "–", T.ink], ["PARLAYS", `${s.parlays.W}-${s.parlays.L}`, T.ink], ["PENDING", String(s.pending), T.chrome]];
  return <div className="bb-stats" style={{ display: "grid", gap: 8 }}>
    {cells.map(([k, v, c]) => <div key={k} style={{ minWidth: 0, border: `1px solid ${T.line}`, padding: "9px 10px", background: "rgba(9,2,17,.5)" }}>
      <div style={{ fontSize: 10, color: T.faint, letterSpacing: 1 }}>{k}</div>
      <div style={{ ...oneLine, fontFamily: F.d, fontSize: "clamp(13px,3.4vw,15px)", fontWeight: 700, color: c, marginTop: 3 }}>{v}</div>
    </div>)}
  </div>;
}
function SlipCard({ sl, canTakeBack, onTakeBack, top = null, liveRows = null, foot = null, track = null, gameOfLeg = null, onSettle = null }) {
  const c = STATUS_C[sl.status], open = sl.status === "pending" && (sl.legs.every(l => !l.res && Date.parse(l.date) > Date.now()) || (sl.outside && !sl.legs.some(l => l.res) && Date.now() - Date.parse(sl.created) < 15 * 60e3));
  const handSettle = l => onSettle && sl.status === "pending" && l.market === "prop" && !l.res && Date.parse(l.date) < Date.now() && (PROP_STATS[l.prop?.stat]?.manual || Date.now() - Date.parse(l.date) > 5 * 3600e3);
  const mark = r => (r === "W" ? ["✓", NEON.green] : r === "L" ? ["✗", NEON.red] : r === "P" ? ["P", T.dim] : ["•", T.faint]);
  const liveLeg = l => { const r = l.res ? null : gameOfLeg ? gameOfLeg(l) : liveRows ? liveRows.get(`${l.sport}|${l.eventId}`) : null; return r && r.state === "in" ? r : null; };
  const isLive = sl.status === "pending" && sl.legs.some(l => liveLeg(l) || l.res || Date.parse(l.date) <= Date.now());
  return <div style={{ marginTop: 10, border: `1px solid ${isLive ? NEON.red : c}66`, background: `${isLive ? NEON.red : c}0d`, padding: "10px 12px" }}>
    {top}
    <div style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr) auto", gap: 10, alignItems: "baseline" }}>
      <span style={{ fontFamily: F.d, fontSize: 11, letterSpacing: 1.5, color: isLive ? NEON.red : c, whiteSpace: "nowrap" }}>{isLive ? <><span style={{ animation: "blink 1.6s infinite" }}>●</span> LIVE</> : sl.status === "cashed" ? "CASHED OUT" : sl.status.toUpperCase()}</span>
      <span style={{ minWidth: 0, overflowWrap: "anywhere", fontSize: 11, color: T.dim }}>{sl.legs.length > 1 ? `${sl.legs.length}-leg parlay` : "straight"} · {new Date(sl.created).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" })}{sl.kalshi ? <span style={{ color: NEON.teal }}> · KALSHI{sl.kalshi.env === "demo" ? " DEMO" : ""}{sl.kalshi.imported ? " APP" : ""}</span> : null}{sl.outside ? <span style={{ color: NEON.gold }}> · {String(sl.outside.book || "OUTSIDE").toUpperCase()}{sl.outside.sgp ? " SGP" : ""}{sl.outside.listed != null ? ` · boosted from ${oddsAs(sl.outside.listed, oddsPref())}` : ""}{sl.outside.fee ? ` · charged ${cash(sl.stake + sl.outside.fee)} (${cash(sl.outside.fee)} fee)` : ""}{sl.outside.protect ? " · Bet Protect" : ""}{sl.legs.some(l => l.late) ? " · added after start" : ""}</span> : null}</span>
      <span style={{ fontFamily: F.d, fontSize: 13, color: "#fff", whiteSpace: "nowrap" }}>{oddsAs(sl.odds, oddsPref())}</span>
    </div>
    <div style={{ marginTop: 8 }}>
      {sl.legs.map((l, i) => { const [m, mc] = mark(l.res), pg = track ? track(l) : null, liveC = pg && pg.kind === "status" && pg.win != null ? (pg.win ? NEON.green : NEON.red) : "#FF8095"; return <div key={i} style={{ display: "grid", gridTemplateColumns: "14px minmax(0,1fr) auto", gap: 8, alignItems: "baseline", padding: "4px 0", borderTop: i ? `1px solid ${T.line}` : "none" }}>
        <span style={{ color: mc, fontWeight: 700 }}>{m}</span>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 12, color: T.ink, overflowWrap: "anywhere" }}>{legLabel(l)}</div>
          {handSettle(l) && <div style={{ display: "flex", gap: 6, marginTop: 4, flexWrap: "wrap", alignItems: "center" }}><span style={{ fontSize: 10, color: T.faint }}>settle it:</span>{[["W", "won", NEON.green], ["L", "lost", NEON.red], ["P", "void", T.dim]].map(([r, t2, cc]) => <button key={r} onClick={() => onSettle(i, r)} style={{ background: "none", border: `1px solid ${cc}88`, color: cc, fontFamily: F.m, fontSize: 10, padding: "3px 8px", cursor: "pointer" }}>{t2}</button>)}</div>}
          {pg && <LegBar p={pg} res={l.res}/>}
          {(r => r ? <div style={{ fontSize: 10, color: liveC, overflowWrap: "anywhere", marginTop: 1 }}>LIVE · {r.sport === "Tennis" || r.sport === "MMA" ? `${r.away.name} ${r.away.score || ""} · ${r.home.name} ${r.home.score || ""}` : `${r.away.abbr || r.away.name} ${r.away.score}-${r.home.score} ${r.home.abbr || r.home.name}`}{r.detail ? ` · ${r.detail}` : ""}</div>
            : <div style={{ fontSize: 10, color: T.faint, overflowWrap: "anywhere", marginTop: 1 }}>{shortGame(l)}{l.final && l.sport !== "Tennis" && l.sport !== "MMA" ? ` · final ${l.final.a}-${l.final.h}` : l.res ? "" : ` · ${whenTxt(l.date)}`}</div>)(liveLeg(l))}
        </div>
        <span style={{ fontFamily: F.d, fontSize: 11, color: T.dim, whiteSpace: "nowrap" }}>{oddsAs(l.odds, oddsPref())}</span>
      </div>; })}
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 10, alignItems: "center", marginTop: 8, paddingTop: 8, borderTop: `1px solid ${T.line}` }}>
      <span style={{ fontSize: 12, color: T.dim, lineHeight: 1.5 }}>Bet <b style={{ color: T.ink }}>{cash(sl.stake)}</b>{sl.status === "pending" ? <> · to win <b style={{ color: NEON.green }}>{cash(sl.stake * ((sl.kalshi?.dec > 1 ? sl.kalshi.dec : sl.outside?.dec > 1 ? sl.outside.dec : amToDec(sl.odds)) - 1) - (sl.outside?.fee || 0))}</b></> : sl.status === "won" ? <> · won <b style={{ color: NEON.green }}>{cash(sl.profit)}</b></> : sl.status === "lost" ? <> · lost <b style={{ color: NEON.red }}>{cash(sl.stake + (sl.outside?.fee > 0 ? sl.outside.fee : 0))}</b>{sl.outside?.fee > 0 ? ` (stake + ${cash(sl.outside.fee)} fee)` : ""}</> : sl.status === "cashed" ? <> · cashed out <b style={{ color: NEON.gold }}>{cash(sl.stake + sl.profit)}</b> <span style={{ color: sl.profit > 0 ? NEON.green : sl.profit < 0 ? NEON.red : T.dim }}>({sCash(sl.profit)})</span></> : " · refunded"}</span>
      {canTakeBack && open && !sl.kalshi ? <button onClick={onTakeBack} style={{ background: "none", border: `1px solid ${T.line}`, color: T.dim, fontFamily: F.m, fontSize: 10, padding: "4px 8px", cursor: "pointer", whiteSpace: "nowrap" }}>take back</button> : <span/>}
    </div>
    {foot}
  </div>;
}

// someone else's Kalshi ticket on LIVE NOW: what it would cash out for right now (only its owner can cash it out).
// Straights and combos with buyers on the book: Kalshi's live bids for those contracts. Other combos: an estimate from each
// leg's current bid (no one can ask Kalshi's market makers on someone else's behalf).
// a ticket's Kalshi market, side and size (what everyone sees of someone's ticket; the same view of your own)
function kView(k) {
  if (!k) return null;
  if (k.mkt) return k;
  const o = (k.orders || [])[0], mkt = k.combo ? k.combo.market_ticker : o?.ticker || null;
  const count = k.combo ? Number(k.combo.contracts) || 0 : (k.orders || []).filter(x => x.ticker === mkt).reduce((a, x) => a + (Number(x.filled) || 0), 0);
  return { env: k.env, combo: !!k.combo, imported: !!k.imported, mkt, side: k.combo ? "yes" : o?.side === "no" ? "no" : "yes", count: Math.round(count * 100) / 100, dec: k.dec > 1 ? k.dec : null };
}
function CashValue({ sl, note = null }) {
  const K = sl.kalshi, [v, setV] = useState(null);
  useEffect(() => {
    if (!K?.mkt || !(K.count > 0)) return;
    let alive = true, timer = null;
    const pull = async () => {
      if (typeof document !== "undefined" && document.hidden) { timer = setTimeout(pull, 5000); return; }
      let next = 4000;                                       // a combo estimate takes a few lookups: every 4 seconds
      try {
        const env = { env: K.env }, book = (await kalshiCall(env, "GET", `markets/${encodeURIComponent(K.mkt)}/orderbook`)).orderbook_fp, sv = sellValue(book, K.side, K.count);
        if (sv.ok) { alive && setV({ value: sv.net, how: "bids" }); next = 2000; }
        else if (K.combo) {
          const legs = (await kalshiCall(env, "GET", `markets/${encodeURIComponent(K.mkt)}`)).market?.mve_selected_legs || [];
          const mk = await Promise.all(legs.map(l => kalshiCall(env, "GET", `markets/${encodeURIComponent(l.market_ticker)}`).then(j => ({ side: l.side, market: j.market })).catch(() => ({ side: l.side, market: null }))));
          const p = comboEstimate(mk);
          alive && setV(p ? { value: Math.round((K.count * p - feeEstimate(K.count, p)) * 100) / 100, how: "est" } : { none: true });
        } else alive && setV({ none: true });
      } catch (_) { /* keep the last value */ }
      if (alive) timer = setTimeout(pull, next);
    };
    pull();
    return () => { alive = false; clearTimeout(timer); };
  }, [K?.mkt]);
  if (!K?.mkt) return null;
  const pl = v && v.value != null ? Math.round((v.value - sl.stake) * 100) / 100 : null;
  return <div style={{ marginTop: 8, paddingTop: 8, borderTop: `1px solid ${T.line}`, fontSize: 12, color: T.dim, lineHeight: 1.5 }}>
    <div>Cash out now {pl != null ? <><b style={{ color: "#fff" }}>{cash(v.value)}</b> <span style={{ color: pl > 0 ? NEON.green : pl < 0 ? NEON.red : T.dim }}>({sCash(pl)})</span></> : <span style={{ color: T.faint }}>{v?.none ? "no bids on Kalshi right now" : "…"}</span>}</div>
    <div style={{ fontSize: 10, color: T.faint, overflowWrap: "anywhere" }}>{v?.how === "est" ? "Estimate from each leg's live Kalshi price" : "Kalshi's live bids, after fees"} · {note || `only ${sl.username || "its owner"} can cash it out`}</div>
  </div>;
}

// under a leg on a live ticket: an empty line that fills purple as the stat comes in, and turns green once it clears
function LegBar({ p, res }) {
  if (!p || p.kind === "status") return null;                 // moneylines: the LIVE score line under it is green / red
  const c = res === "L" ? NEON.red : res === "W" ? NEON.green : p.win === true ? NEON.green : p.win === false ? NEON.red : NEON.purple;
  const fmt = v => (Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10));
  const sgn = v => (v > 0 ? `+${fmt(v)}` : v === 0 ? "PK" : fmt(v));
  const track = { height: 6, background: "rgba(241,230,255,.07)", border: `1px solid ${T.line}`, overflow: "hidden", position: "relative" };
  // a number riding above the bar: `at` is where along it (0-100), `anchor` which edge of the number sits there
  const tag = (txt, at, color, anchor = "mid", key) => <span key={key} style={{ position: "absolute", bottom: 0, left: `${at}%`, transform: anchor === "end" ? "translateX(-100%)" : anchor === "start" ? "none" : `translateX(-${at}%)`, fontFamily: F.d, fontSize: 10, fontWeight: 700, color, whiteSpace: "nowrap", lineHeight: 1, transition: "left .6s ease, transform .6s ease" }}>{txt}</span>;
  const above = kids => <div style={{ position: "relative", height: 13, marginTop: 4 }}>{kids}</div>;
  if (p.kind === "margin") {
    // the line in the middle; the fill runs green to the right by how much it's covering, red to the left by how much
    // it's short, and that many points (from covering) ride on the end of it
    // covering: the whole line goes green to the end (like a prop that's cleared); the team's lead rides on the fill's end
    const cover = p.m > 0, w = cover ? 50 : Math.min(50, (Math.abs(p.m) / p.scale) * 50), gap = Math.max(w, 10), end = cover ? 100 : p.m === 0 ? 60 : 50 - gap;
    return <div>
      {above([tag(sgn(p.line), 50, T.ink, "mid", "l"), tag(fmt(p.lead ?? Math.abs(p.m)), end, c, cover ? "end" : p.m === 0 ? "start" : (end < 12 ? "start" : "end"), "a")])}
      <div role="progressbar" aria-valuenow={p.m} aria-label={p.text} style={{ ...track, marginTop: 2 }}>
        <div style={{ position: "absolute", top: 0, bottom: 0, left: cover ? "0%" : `${50 - w}%`, width: cover ? "100%" : `${w}%`, background: c, boxShadow: `0 0 8px ${c}aa`, transition: "all .6s ease" }}/>
        <div style={{ position: "absolute", top: -1, bottom: -1, left: "50%", width: 1, background: T.ink }}/>
      </div>
      <div style={{ marginTop: 3, fontSize: 10, color: c, overflowWrap: "anywhere" }}>{p.m > 0 ? "✓ " : ""}{p.text}</div>
    </div>;
  }
  const pct = p.target > 0 ? Math.max(0, Math.min(100, (p.value / p.target) * 100)) : 0;
  return <div>
    {above(p.done || pct >= 100 ? tag(fmt(p.value), 100, c, "end", "v")
      : [tag(fmt(p.value), Math.min(pct, 78), c, "mid", "v"), tag(fmt(p.target), 100, T.ink, "end", "t")])}
    <div role="progressbar" aria-valuenow={p.value} aria-valuemax={p.target} aria-label={`${fmt(p.value)} of ${fmt(p.target)} ${p.unit}`} style={{ ...track, marginTop: 2 }}>
      <div style={{ width: `${pct}%`, height: "100%", background: c, boxShadow: `0 0 8px ${c}aa`, transition: "width .6s ease" }}/>
    </div>
    <div style={{ marginTop: 3, fontSize: 10, color: c, overflowWrap: "anywhere" }}>{fmt(p.value)} / {fmt(p.target)} {p.unit}{p.under ? ` · ${p.text}` : p.done ? " ✓" : ""}</div>
  </div>;
}

// ---------- CASH OUT: a slip bought on Kalshi, sold back at Kalshi's live price ----------
// Straights (and combos with buyers on the book) sell into the order book: the value is what the current bids pay for
// your contracts, after Kalshi's fee. A combo with no book is priced by market makers (an RFQ, kept open while you look).
// One tap sells: all of it at the value shown or better, or nothing.
function CashOut({ sl, kal, onCashed }) {
  const K = sl.kalshi, combo = !!K.combo;
  const ticker = combo ? K.combo.market_ticker : K.orders?.[0]?.ticker;
  const side = combo ? "yes" : K.orders?.[0]?.side === "no" ? "no" : "yes";
  const owned = combo ? Number(K.combo.contracts) || 0 : (K.orders || []).filter(o => o.ticker === ticker).reduce((a, o) => a + (Number(o.filled) || 0), 0);
  const [v, setV] = useState(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState(null), [armed, setArmed] = useState(false);
  const cur = useRef(null), rfq = useRef(null), busyRef = useRef(false);
  // two taps: CASH OUT asks, CONFIRM sells (the ask lapses after 15 seconds so a stale tap can't sell)
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 15000); return () => clearTimeout(t); }, [armed]);
  const ready = !!kal && kal.env === K.env && !!ticker && owned > 0;
  useEffect(() => {
    if (!ready) return;
    let alive = true, made = null;
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    let pos = null, posAt = 0;
    (async () => {
      while (alive) {
        if (busyRef.current) { await sleep(500); continue; }
        if (typeof document !== "undefined" && document.hidden) { await sleep(2000); continue; }
        // the price as fast as Kalshi gives it: the bids every second; the position itself every 10 seconds
        let wait = 1000;
        try {
          if (!pos || Date.now() - posAt > 10000) { pos = positionOf(await kalshiCall(kal, "GET", `portfolio/positions?ticker=${encodeURIComponent(ticker)}`), ticker); posAt = Date.now(); }
          if (pos.side !== side || !(pos.count > 0)) { cur.current = null; alive && setV({ gone: true }); pos = null; await sleep(15000); continue; }
          const count = Math.round(Math.min(owned, pos.count) * 100) / 100;
          const book = (await kalshiCall({ env: kal.env }, "GET", `markets/${encodeURIComponent(ticker)}/orderbook`)).orderbook_fp;
          const sv = sellValue(book, side, count);
          if (sv.ok) cur.current = { how: "book", count, sv, value: sv.net };
          else if (combo) {
            // no buyers on the combo's book: ask the market makers, and keep the ask open while this card is up
            if (!rfq.current) {
              try { rfq.current = made = (await kalshiCall(kal, "POST", "communications/rfqs", { market_ticker: ticker, contracts_fp: count.toFixed(2), rest_remainder: false, replace_existing: false })).id; }
              catch (e) { const mineR = ((await kalshiCall(kal, "GET", "communications/rfqs?user_filter=self&limit=50").catch(() => ({}))).rfqs || []).find(r => r.market_ticker === ticker && r.status === "open"); if (mineR) rfq.current = mineR.id; else throw e; }
            }
            const best = bestSellQuote((await kalshiCall(kal, "GET", quotesPath(rfq.current))).quotes);
            cur.current = best ? { how: "rfq", count, best, rfq: rfq.current, value: Math.round((count * best.price - feeEstimate(count, best.price)) * 100) / 100 } : { how: "rfq", count, none: true };
          } else cur.current = { how: "book", count, none: true, why: sv.why };
          alive && setV(cur.current);
        } catch (e) { alive && setV(x => ({ ...(x || {}), err: e.message })); }
        await sleep(wait);
      }
    })();
    return () => { alive = false; if (made && !busyRef.current) kalshiCall(kal, "DELETE", `communications/rfqs/${made}`).catch(() => {}); };
  }, [ready, ticker]);
  const settle = async (proceeds, sale) => {
    await api("POST", `slips/${sl.id}/cashout`, { proceeds, sale });
    onCashed(`Cashed out on Kalshi for ${cash(proceeds)} (${sCash(Math.round((proceeds - sl.stake) * 100) / 100)}).`);
  };
  const sell = async () => {
    const want = cur.current;
    if (!want || want.none || busyRef.current) return;
    busyRef.current = true; setBusy(true); setMsg(null); setArmed(false);
    try {
      if (want.how === "book") {
        // the book right now: never sell for less than the value on the button
        const book = (await kalshiCall({ env: kal.env }, "GET", `markets/${encodeURIComponent(ticker)}/orderbook`)).orderbook_fp, now = sellValue(book, side, want.count);
        if (!now.ok || now.net < want.value - 0.005) { if (now.ok) { cur.current = { ...want, sv: now, value: now.net }; setV(cur.current); } setMsg(now.ok ? `The bids just dropped: it's ${cash(now.net)} now. Nothing was sold. Tap again to cash out at the new value.` : `${now.why} Nothing was sold.`); return; }
        const o = await kalshiCall(kal, "POST", "portfolio/events/orders", { ...sellOrder(ticker, side, want.count, want.sv.worst), client_order_id: crypto.randomUUID() });
        const filled = parseFloat(o.fill_count || "0");
        if (!(filled > 0)) { setMsg("The bids moved before it filled, so nothing was sold. The value below is live; tap again."); return; }
        const avgYes = parseFloat(o.average_fill_price || (side === "yes" ? want.sv.worst : 1 - want.sv.worst)), got = side === "yes" ? avgYes : 1 - avgYes;
        const fee = parseFloat(o.average_fee_paid || "0") * filled || feeEstimate(filled, got);
        await settle(Math.round((filled * got - fee) * 100) / 100, { how: "order", order_id: o.order_id, price: got, count: filled });
        return;
      }
      // a maker's quote: sell YES into their YES bid; if they back out, the next one at that price or better
      const floor = want.best.price, tried = new Set(), t0 = Date.now();
      let pick = want.best;
      while (Date.now() - t0 < 20000) {
        if (!pick) { await new Promise(r => setTimeout(r, 500)); pick = bestSellQuote((await kalshiCall(kal, "GET", quotesPath(want.rfq)).catch(() => ({ quotes: [] }))).quotes, { minPrice: floor, skip: tried }); continue; }
        tried.add(pick.quote.id);
        const ok = await kalshiCall(kal, "PUT", `communications/rfqs/${want.rfq}/quotes/${pick.quote.id}/accept`, { accepted_side: "yes" }).then(() => true).catch(() => false);
        const s0 = Date.now();
        while (ok && Date.now() - s0 < 6000) {
          await new Promise(r => setTimeout(r, 600));
          const q = ((await kalshiCall(kal, "GET", quotesPath(want.rfq)).catch(() => ({ quotes: [] }))).quotes || []).find(x => x.id === pick.quote.id);
          if (q?.status === "executed") {
            const real = await kalshiFilled(kal, q.rfq_creator_order_id, "yes");
            const n = real?.count || sellYesContracts(q) || want.count, p = real?.price || parseFloat(q.yes_bid_dollars);
            rfq.current = null;
            await settle(real ? real.net : Math.round((n * p - feeEstimate(n, p)) * 100) / 100, { how: "rfq", quote_id: q.id, price: p, count: n });
            return;
          }
          if (!q || q.status === "cancelled") break;
        }
        pick = null;
      }
      setMsg(`No maker would take it at ${cents(floor)} or better just now, so nothing was sold. The value below is live.`);
    } catch (e) { setMsg(`Kalshi: ${e.message} Nothing was sold.`); }
    finally { busyRef.current = false; setBusy(false); }
  };
  const box = { marginTop: 8, paddingTop: 8, borderTop: `1px solid ${T.line}` };
  // no key for this ticket on this device: the value still shows (from Kalshi's public prices), the button needs the key
  if (!ready) return <CashValue sl={{ ...sl, kalshi: kView(K) }} note={!kal ? "connect your Kalshi key in Tools → Kalshi to cash out" : kal.env !== K.env ? `bought on Kalshi ${K.env === "demo" ? "demo" : "live"}; your key here is for ${kal.env}` : "couldn't read this ticket's Kalshi position"}/>;
  const val = v && !v.none && !v.gone && v.value != null ? v.value : null, pl = val != null ? Math.round((val - sl.stake) * 100) / 100 : null;
  return <div style={box}>
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 8 }}>
      <div style={{ minWidth: 0, fontSize: 12, color: T.dim, lineHeight: 1.5 }}>
        <div>Cash out now {val != null ? <><b style={{ color: "#fff" }}>{cash(val)}</b> <span style={{ color: pl > 0 ? NEON.green : pl < 0 ? NEON.red : T.dim }}>({sCash(pl)})</span></> : null}</div>
        <div style={{ fontSize: 10, color: T.faint, overflowWrap: "anywhere" }}>{!v ? "Reading Kalshi…" : v.gone ? "This position isn't open on Kalshi anymore (sold or settled there)." : v.none ? (v.how === "rfq" ? "Asking Kalshi's market makers for a price…" : v.why || "No bids on Kalshi right now.") : `${v.count} contracts · ${v.how === "rfq" ? "market maker's price" : "Kalshi's live bids"}, after fees · live`}{v?.err ? ` · couldn't refresh: ${v.err}` : ""}</div>
      </div>
      {!armed || busy ? <button onClick={() => { setMsg(null); setArmed(true); }} disabled={val == null || busy} aria-label="cash out" style={{ ...btnStyle(val != null && !busy), width: "100%", padding: "11px 12px", borderColor: val != null && !busy ? NEON.gold : T.line, background: val != null && !busy ? "rgba(255,194,38,.14)" : "none", color: val != null && !busy ? NEON.gold : T.faint, whiteSpace: "nowrap" }}>{busy ? "SELLING ON KALSHI…" : val != null ? `CASH OUT ${cash(val)}` : "CASH OUT"}</button>
        : <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8 }}>
          <button onClick={sell} disabled={val == null} aria-label="confirm cash out" style={{ ...btnStyle(val != null), padding: "11px 8px", borderColor: NEON.gold, background: "rgba(255,194,38,.32)", color: "#fff", fontWeight: 700, overflowWrap: "anywhere" }}>{val != null ? `CONFIRM CASH OUT ${cash(val)}` : "CONFIRM CASH OUT"}</button>
          <button onClick={() => setArmed(false)} aria-label="cancel cash out" style={{ ...btnStyle(false), padding: "11px 12px", color: T.dim, cursor: "pointer", whiteSpace: "nowrap" }}>CANCEL</button>
        </div>}
    </div>
    {msg && <div style={{ marginTop: 6, fontSize: 11, color: NEON.gold, lineHeight: 1.5 }}>{msg}</div>}
  </div>;
}

// ---------- live legs: the scores and, for games with a player prop riding, the box score, every 30 seconds ----------
// (LIVE TICKETS and MY BETS): which game each leg is on, whether a slip is live, and each leg's progress
function useLegTrack(slips, on) {
  const [scores, setScores] = useState(null), [boxes, setBoxes] = useState(() => new Map()), ref = useRef(slips);
  ref.current = slips;
  useEffect(() => {
    if (!on) return;
    let alive = true, timer = null;
    const tick = async () => {
      if (typeof document !== "undefined" && document.hidden) { timer = setTimeout(tick, 15000); return; }
      try {
        _betRows = null;
        const b = await loadBetRows();
        if (!alive) return;
        setScores(new Map(b.rows.map(r => [`${r.sport}|${r.id}`, r])));
        const games = new Map();
        for (const t of ref.current || []) for (const l of t.legs || []) { const p = !l.res && propOf(l), r = p ? gameFor(b.rows, p.sport, p.teams) : !l.res && l.market === "prop" ? b.rows.find(x => x.sport === l.sport && String(x.id) === String(l.eventId)) : null; if (r && (r.state === "in" || r.state === "post")) games.set(`${r.sport}|${r.id}`, r); }
        const got = await Promise.all([...games.values()].map(r => getJSON(summaryUrl(r.sport, r.league, r.id)).then(j => [`${r.sport}|${r.id}`, parseFinal(j, r.sport)]).catch(() => null)));
        if (alive && got.some(Boolean)) setBoxes(m => { const n = new Map(m); for (const x of got) if (x) n.set(x[0], x[1]); return n; });
      } catch (_) { /* next pass */ }
      if (alive) timer = setTimeout(tick, 30000);
    };
    tick();
    return () => { alive = false; clearTimeout(timer); };
  }, [on, !!slips]);
  const rowsArr = useMemo(() => (scores ? [...scores.values()] : []), [scores]);
  const gameOf = l => { const p = propOf(l) || kalshiGameLeg(l); return p ? gameFor(rowsArr, p.sport, p.teams) : scores?.get(`${l.sport}|${l.eventId}`) || null; };
  const isLiveNow = t => t.status === "pending" && (t.live || t.legs.some(l => !l.res && (Date.parse(l.date) <= Date.now() || gameOf(l)?.state === "in")));
  const track = l => { const r = gameOf(l); return r ? legProgress(l, r, propOf(l) || l.market === "prop" ? boxes.get(`${r.sport}|${r.id}`) : null) : null; };
  return { scores, gameOf, isLiveNow, track };
}

// ---------- everyone's tickets: LIVE (riding now or later today, tail any of them) and PAST (every settled ticket) ----------
const etDayOf = iso => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
function Tickets({ kind, onOpen, kal = null, onTools, onTailed, onCashed }) {
  const [tailing, setTailing] = useState(null);              // the ticket being tailed: its slip opens right under it
  const [d, setD] = useState(null), [err, setErr] = useState(null), [st, setSt] = useState("all"), [busy, setBusy] = useState(false);
  const q = s => `tickets/${kind}${kind === "past" && s !== "all" ? `?status=${s}` : ""}`;
  const { scores, gameOf, isLiveNow, track: trackLeg } = useLegTrack(d?.tickets, kind === "live");
  useEffect(() => {
    let on = true, timer = null;
    const pull = async () => {
      if (typeof document !== "undefined" && document.hidden) { timer = setTimeout(pull, 20000); return; }
      try { const j = await api("GET", q(st)); if (on) { setD(j); setErr(null); } } catch (e) { if (on) setErr(e.message); }
      if (kind === "live") timer = setTimeout(pull, 60000);
    };
    setD(null); pull();
    return () => { on = false; clearTimeout(timer); };
  }, [kind, st]);
  const more = async () => { setBusy(true); try { const j = await api("GET", `${q(st)}${st === "all" ? "?" : "&"}before=${encodeURIComponent(d.tickets.at(-1).settled)}`); setD({ ...d, tickets: [...d.tickets, ...j.tickets], more: j.more }); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  if (err && !d) return <Panel color={NEON.red}><div style={{ fontSize: 13, color: "#FF8095" }}>{err}</div></Panel>;
  const head = t => {
    const open = kind === "live" && t.legs.some(l => !l.res);       // anything still riding, upcoming or live
    return <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 10, alignItems: "center", paddingBottom: 8, marginBottom: 8, borderBottom: `1px solid ${T.line}` }}>
      <div style={{ minWidth: 0 }}>
        <button onClick={() => onOpen(t.username)} style={{ maxWidth: "100%", padding: 0, border: "none", background: "none", color: t.you ? T.chrome : "#fff", fontFamily: F.d, fontSize: 13, fontWeight: 700, letterSpacing: 0.5, cursor: "pointer", textAlign: "left", overflowWrap: "anywhere" }}>{t.username}{t.you ? <span style={{ fontFamily: F.m, fontSize: 11, fontWeight: 400, color: T.dim }}> · you</span> : null}</button>
        {(t.tails > 0 || t.tailOf) && <div style={{ fontSize: 10, color: T.faint, marginTop: 2, lineHeight: 1.5, overflowWrap: "anywhere" }}>{t.tails > 0 ? <span style={{ color: NEON.gold }}>{t.tails} tailing</span> : null}{t.tails > 0 && t.tailOf ? " · " : ""}{t.tailOf ? `tailed ${t.tailOf}` : ""}</div>}
      </div>
      {open ? <button onClick={() => setTailing(tailing?.id === t.id ? null : { id: t.id, from: t.you ? "your own ticket" : t.username, legs: t.legs.filter(l => !l.res && l.market !== "prop"), left: t.legs.filter(l => l.res).length, props: t.legs.filter(l => !l.res && l.market === "prop").length })} aria-pressed={tailing?.id === t.id} aria-label={`tail ${t.you ? "your ticket" : t.username}`} style={{ ...btnStyle(), borderColor: NEON.gold, background: tailing?.id === t.id ? "rgba(255,194,38,.3)" : "rgba(255,194,38,.12)", color: tailing?.id === t.id ? "#fff" : NEON.gold, whiteSpace: "nowrap" }}>{tailing?.id === t.id ? "TAIL ▾" : "TAIL ▸"}</button> : <span/>}
    </div>;
  };
  const card = t => <Fragment key={t.id}>
    <SlipCard sl={t} top={head(t)} liveRows={kind === "live" ? scores : null} track={kind === "live" && isLiveNow(t) ? trackLeg : null} gameOfLeg={kind === "live" ? gameOf : null}
      foot={kind === "live" && t.status === "pending" && t.kalshi ? (t.you ? <CashOut sl={t} kal={kal} onCashed={m => onCashed && onCashed(m)}/> : <CashValue sl={t}/>) : null}/>
    {kind === "live" && tailing?.id === t.id && <NewSlip key={`tail${t.id}`} seed={tailing} onUnseed={() => setTailing(null)} kal={kal} onTools={onTools} onPlaced={msg => { setTailing(null); onTailed && onTailed(msg); }}/>}
  </Fragment>;
  if (kind === "live") {
    const today = etDayOf(new Date().toISOString()), list = d?.tickets || [];
    const groups = [["LIVE NOW", list.filter(isLiveNow)], ["LATER TODAY", []], ["UPCOMING", []]];
    for (const t of list) if (!groups[0][1].includes(t)) (t.next && (etDayOf(t.next) === today || etDayOf(t.next) === sportsDayISO(0)) ? groups[1][1] : groups[2][1]).push(t);
    return <>
      <div style={{ marginTop: 14, fontSize: 11, color: T.dim, lineHeight: 1.6 }}>Everyone's tickets that are still riding. Tap <span style={{ color: NEON.gold }}>TAIL ▸</span> on any ticket to bet the same picks right here, upcoming or live (live games go through Kalshi). Updates every minute.</div>
      {!d && <Panel><div style={{ fontSize: 12, color: T.dim }}>Loading tickets…</div></Panel>}
      {d && !list.length && <Panel><div style={{ fontSize: 12, color: T.dim }}>No tickets riding right now.</div></Panel>}
      {d && groups.filter(([, g]) => g.length).map(([title, g]) => <Panel key={title} title={title} right={`${g.length} ticket${g.length > 1 ? "s" : ""}`} color={title === "LIVE NOW" ? NEON.red : T.chrome}>{g.map(card)}</Panel>)}
    </>;
  }
  const tot = d?.totals;
  return <>
    <div role="group" aria-label="filter past tickets" style={{ display: "grid", gridTemplateColumns: "repeat(5,minmax(0,1fr))", marginTop: 14, border: `1px solid ${T.line}` }}>
      {[["all", "ALL"], ["won", "WON"], ["lost", "LOST"], ["cashed", "CASHED"], ["push", "PUSH"]].map(([k, t]) => <button key={k} onClick={() => setSt(k)} aria-pressed={st === k} style={{ padding: "8px 2px", border: "none", background: st === k ? "rgba(143,0,255,0.3)" : "none", color: st === k ? "#fff" : T.dim, fontFamily: F.d, fontSize: 11, letterSpacing: 1, cursor: "pointer" }}>{t}</button>)}
    </div>
    <Panel title="PAST TICKETS" right={tot ? <span>site <b style={{ color: T.ink }}>{tot.W}-{tot.L}{tot.P ? `-${tot.P}` : ""}</b> · <span style={{ color: tot.net > 0 ? NEON.green : tot.net < 0 ? NEON.red : T.dim }}>{sCash(tot.net)}</span></span> : null}>
      {!d && <div style={{ fontSize: 12, color: T.dim }}>Grading and loading…</div>}
      {d && !d.tickets.length && <div style={{ fontSize: 12, color: T.dim }}>No {st === "all" ? "settled" : st} tickets yet.</div>}
      {d && d.tickets.map(card)}
      {d?.more && <button onClick={more} disabled={busy} style={{ ...btnStyle(!busy), width: "100%", marginTop: 12 }}>{busy ? "LOADING…" : "LOAD MORE"}</button>}
      {err && d && <div style={{ fontSize: 12, color: "#FF8095", marginTop: 8 }}>{err}</div>}
    </Panel>
  </>;
}

// ---------- leaderboards: by record ("5 for 7") and by money ----------
// the leaderboard: every ticket is one bet (a parlay is one bet). The fun up top: the podium, this week's race, awards
// and all-time records; then the full boards by record and by money, each with its bankroll line and badges.
const BADGE = { week: ["👑", "King of the Week"], hot: ["🔥", "On Fire"], sharp: ["🎯", "Sharpshooter"], shark: ["🦈", "The Shark"], hit: ["💥", "Biggest Hit"], long: ["🚀", "Longshot Legend"],
  parlay: ["🎰", "Parlay King"], tail: ["🧲", "Tail Magnet"], roller: ["💎", "High Roller"], grind: ["⚙️", "The Grinder"], cold: ["🧊", "Ice Cold"] };
function Spark({ pts, w = 90, h = 26 }) {
  if (!pts || pts.length < 2) return <span style={{ display: "inline-block", width: w }}/>;
  const lo = Math.min(0, ...pts), hi = Math.max(0, ...pts), sp = hi - lo || 1, X = i => (i / (pts.length - 1)) * w, Y = v => h - ((v - lo) / sp) * h, end = pts[pts.length - 1];
  return <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`bankroll ${end >= 0 ? "up" : "down"} ${Math.abs(end).toFixed(2)} dollars over ${pts.length - 1} bets`} style={{ display: "block", flexShrink: 0 }}>
    <line x1="0" y1={Y(0)} x2={w} y2={Y(0)} stroke="rgba(167,80,255,.35)" strokeDasharray="3 3"/>
    <polyline points={pts.map((v, i) => `${X(i)},${Y(v)}`).join(" ")} fill="none" stroke={end >= 0 ? NEON.green : NEON.red} strokeWidth="1.6"/>
    <circle cx={w} cy={Y(end)} r="2.2" fill={end >= 0 ? NEON.green : NEON.red}/>
  </svg>;
}
function Leaderboard({ onOpen }) {
  const [d, setD] = useState(null), [err, setErr] = useState(null);
  useEffect(() => { api("GET", "board").then(setD).catch(e => setErr(e.message)); }, []);
  if (err) return <Panel color={NEON.red}><div style={{ fontSize: 13, color: "#FF8095" }}>{err}</div></Panel>;
  if (!d) return <Panel><div style={{ fontSize: 12, color: T.dim }}>Grading and loading…</div></Panel>;
  const fun = d.fun || { week: [], awards: [], records: {}, players: {} }, P = u => fun.players?.[u] || {};
  const badges = u => (P(u).badges || []).map(k => BADGE[k] ? <span key={k} title={BADGE[k][1]} aria-label={BADGE[k][1]} style={{ marginLeft: 4 }}>{BADGE[k][0]}</span> : null);
  const row = (p, i, right, sub) => <button key={p.username} onClick={() => onOpen(p.username)} style={{ display: "grid", gridTemplateColumns: "26px minmax(0,1fr) auto auto", gap: 10, alignItems: "center", width: "100%", padding: "10px 4px", border: "none", borderTop: i ? `1px solid ${T.line}` : "none", background: p.you ? "rgba(143,0,255,.14)" : "none", cursor: "pointer", textAlign: "left", fontFamily: F.m }}>
    <span style={{ fontFamily: F.d, fontSize: 14, fontWeight: 700, color: i === 0 ? NEON.gold : i === 1 ? NEON.silver : i === 2 ? "#E08A4F" : T.dim, textAlign: "center" }}>{i + 1}</span>
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 13, color: "#fff", overflowWrap: "anywhere" }}>{p.username}{badges(p.username)}</div>
      <div style={{ fontSize: 10, color: T.faint, lineHeight: 1.5, marginTop: 1 }}>{p.you ? <span style={{ color: T.chrome }}>you · </span> : null}{sub}</div>
    </div>
    <span className="bb-hide-narrow"><Spark pts={P(p.username).series} w={70} h={22}/></span>
    <span style={{ fontFamily: F.d, fontSize: 15, fontWeight: 700, whiteSpace: "nowrap", color: right.c }}>{right.v}</span>
  </button>;
  const pod = d.money.slice(0, 3), order = [pod[1], pod[0], pod[2]].filter(Boolean), medal = { 0: NEON.gold, 1: NEON.silver, 2: "#E08A4F" };
  const R = fun.records || {}, wk = fun.week || [], wkMax = Math.max(1, ...wk.map(x => Math.abs(x.net)));
  const sg = v => `${v >= 0 ? "+" : "-"}$${Math.abs(v).toFixed(2)}`, od = o => `${o > 0 ? "+" : ""}${o}`;
  return <>
    {pod.length > 0 && <Panel title="THE PODIUM" right="by money">
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${order.length},minmax(0,1fr))`, gap: 8, alignItems: "end" }}>
        {order.map(p => { const i = d.money.indexOf(p), c = medal[i], h = i === 0 ? 150 : i === 1 ? 118 : 96;
          return <button key={p.username} onClick={() => onOpen(p.username)} style={{ display: "grid", alignContent: "end", justifyItems: "center", gap: 4, minWidth: 0, minHeight: h, padding: "10px 6px", border: `1px solid ${c}`, background: `linear-gradient(180deg, ${c}26, rgba(14,4,26,.85))`, boxShadow: i === 0 ? `0 0 24px ${c}55` : "none", color: "#fff", cursor: "pointer", fontFamily: F.m }}>
            {i === 0 && <span aria-hidden="true" style={{ fontSize: 22 }}>👑</span>}
            <span style={{ fontFamily: F.d, fontWeight: 900, fontSize: i === 0 ? 26 : 20, color: c }}>{i + 1}</span>
            <span style={{ fontSize: 12, overflowWrap: "anywhere", textAlign: "center" }}>{p.username}{p.you ? <span style={{ color: T.chrome }}> · you</span> : null}</span>
            <span style={{ fontFamily: F.d, fontSize: 13, color: p.net >= 0 ? NEON.green : NEON.red }}>{sg(p.net)}</span>
            <span style={{ fontSize: 10, color: T.dim }}>{p.W}-{p.L}</span>
            <Spark pts={P(p.username).series} w={64} h={18}/>
          </button>; })}
      </div>
    </Panel>}
    {wk.length > 0 && <Panel title="THIS WEEK'S RACE" right={`since Mon ${fun.weekOf ? new Date(fun.weekOf + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric" }) : ""}`}>
      {wk.map((x, i) => <div key={x.username} style={{ display: "grid", gridTemplateColumns: "minmax(0,110px) minmax(0,1fr) auto", gap: 10, alignItems: "center", padding: "6px 0", borderTop: i ? `1px solid ${T.line}` : "none" }}>
        <span style={{ fontSize: 12, overflowWrap: "anywhere", color: x.you ? T.chrome : T.ink }}>{i === 0 && x.net > 0 ? "👑 " : ""}{x.username}</span>
        <div style={{ position: "relative", height: 10, background: "rgba(241,230,255,.06)" }}><div style={{ position: "absolute", left: x.net >= 0 ? "50%" : `${50 - (Math.abs(x.net) / wkMax) * 50}%`, width: `${(Math.abs(x.net) / wkMax) * 50}%`, top: 0, bottom: 0, background: x.net >= 0 ? NEON.green : NEON.red, boxShadow: `0 0 8px ${x.net >= 0 ? NEON.green : NEON.red}88` }}/><div style={{ position: "absolute", left: "50%", top: -2, bottom: -2, width: 1, background: T.line }}/></div>
        <span style={{ fontFamily: F.d, fontSize: 12, whiteSpace: "nowrap", color: x.net >= 0 ? NEON.green : NEON.red }}>{sg(x.net)} <span style={{ fontFamily: F.m, color: T.faint, fontSize: 10 }}>· {x.bets}</span></span>
      </div>)}
    </Panel>}
    {(fun.awards || []).length > 0 && <Panel title="AWARDS" right="who's earned what">
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(122px,1fr))", gap: 8 }}>
        {fun.awards.map(a => <button key={a.k} onClick={() => onOpen(a.who)} style={{ display: "grid", gap: 4, justifyItems: "start", padding: 10, border: `1px solid ${a.k === "cold" ? "#5B7CFF88" : T.line}`, background: a.k === "cold" ? "rgba(91,124,255,.08)" : "rgba(143,0,255,.08)", color: T.ink, fontFamily: F.m, cursor: "pointer", textAlign: "left", minWidth: 0 }}>
          <span style={{ fontSize: 20 }} aria-hidden="true">{BADGE[a.k]?.[0]}</span>
          <span style={{ fontFamily: F.d, fontSize: 10, letterSpacing: 1.5, color: T.chrome }}>{a.title.toUpperCase()}</span>
          <b style={{ fontSize: 13, color: "#fff", overflowWrap: "anywhere" }}>{a.who}</b>
          <span style={{ fontFamily: F.d, fontSize: 12, color: a.k === "cold" ? "#9DB1FF" : NEON.green }}>{a.stat}</span>
          <span style={{ fontSize: 10, color: T.faint, lineHeight: 1.4 }}>{a.why}</span>
        </button>)}
      </div>
    </Panel>}
    {(R.biggest || R.longest || R.streak || R.parlay) && <Panel title="ALL-TIME RECORDS" right="the books">
      {[R.biggest && ["Biggest single win", `${sg(R.biggest.profit)} at ${od(R.biggest.odds)}${R.biggest.legs > 1 ? ` · ${R.biggest.legs} legs` : ""}`, R.biggest.who],
        R.longest && ["Longest odds cashed", `${od(R.longest.odds)} (${sg(R.longest.profit)})`, R.longest.who],
        R.streak && ["Longest win streak", `W${R.streak.n}`, R.streak.who],
        R.parlay && ["Biggest parlay hit", `${R.parlay.legs} legs (${sg(R.parlay.profit)})`, R.parlay.who]].filter(Boolean).map(([t, v, who], i) =>
        <div key={t} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 10, padding: "8px 0", borderTop: i ? `1px solid ${T.line}` : "none", fontSize: 12 }}>
          <span style={{ color: T.dim }}>{t} · <button onClick={() => onOpen(who)} style={{ border: "none", background: "none", padding: 0, color: "#fff", fontFamily: F.m, fontSize: 12, cursor: "pointer", textDecoration: "underline" }}>{who}</button></span><b style={{ color: NEON.gold, whiteSpace: "nowrap" }}>{v}</b></div>)}
    </Panel>}
    <Panel title="BY RECORD" right="win %, then wins · one ticket = one bet">
      {!d.record.length && <div style={{ fontSize: 12, color: T.dim }}>No graded bets yet. The board fills in as games finish.</div>}
      {d.record.map((p, i) => row(p, i, { v: `${p.W}-${p.L}`, c: T.ink }, `${pctTxt(p.pct)} · ${p.W} for ${p.W + p.L}${p.P ? ` · ${p.P} push` : ""}${p.streak ? ` · streak ${p.streak}` : ""}`))}
    </Panel>
    <Panel title="BY MONEY" right="net winnings">
      {!d.money.length && <div style={{ fontSize: 12, color: T.dim }}>No graded bets yet.</div>}
      {d.money.map((p, i) => row(p, i, { v: sCash(p.net), c: p.net > 0 ? NEON.green : p.net < 0 ? NEON.red : T.ink }, `won ${cash(p.won)} · ROI ${p.roi != null ? `${p.roi > 0 ? "+" : ""}${(p.roi * 100).toFixed(1)}%` : "–"}`))}
    </Panel>
    {d.waiting.length > 0 && <div style={{ fontSize: 11, color: T.faint, marginTop: 10, lineHeight: 1.6 }}>Not ranked yet (no graded bets): {d.waiting.join(", ")}</div>}
  </>;
}

// ─── FINAL REPORT: tap a finished game. Score by period, a rundown from the numbers, the algo's pre-game call and
// what it learned, team stats, how it was scored, and every player's line. ──────────────────────────────────────
const keepScores = t => String(t).replace(/(\d)-(\d)/g, "$1\u2060-\u2060$2");   // a score like 21-14 never splits across lines
const initialName = n => { const p = String(n || "").trim().split(/\s+/); return p.length > 1 ? `${p[0][0]}. ${p.slice(1).join(" ")}` : n; };
async function trackRecordFor(sport, row) {
  const day = etISO(row.date), f = await dataFile(`track/${sport}/${day.slice(0, 7)}.json`), gs = f?.games || {};
  if (isIndiv(sport)) return Object.values(gs).find(g => String(g.eid) === String(row.id)) || null;
  const hit = gs[`${sport}|${day}|${row.away.abbr}@${row.home.abbr}`] || Object.values(gs).find(g => g.day === day && g.away.abbr === row.away.abbr && g.home.abbr === row.home.abbr) || null;
  if (hit || !row.slug) return hit;
  // not in the log yet: rebuild the call from pre-game data now (the background tracker logs the same rebuild)
  const rec = await reconstructCall(sport, row.slug, row.id, ymd(new Date(row.date))).catch(() => null);
  if (!rec) return null;
  const { as, hs } = rec.final, out = { ...rec, fresh: true, result: { as, hs, at: Date.now() } };
  out.plays = out.plays.map(pl => ({ ...pl, ...gradePlay(pl, as, hs, !!SPORT_CFG[sport]?.hasDraw) }));
  return out;
}
function FinalScreen({ sport, row: row0, onBack, live = false, onSim }) {
  const [d, setD] = useState(null), [err, setErr] = useState(null), [side, setSide] = useState("away"), [row, setRow] = useState(row0), [at, setAt] = useState(null);
  useEffect(() => {
    let on = true, timer = null;
    const pull = async () => {
      if (live && typeof document !== "undefined" && document.hidden) { timer = setTimeout(pull, 15000); return; }
      let F = null, r = row0, ended = false;
      if (isIndiv(sport)) {                                // tennis / MMA: the board row is the box score; re-read it while live
        if (live) { try { const j = await board(sport, row0.slug, ymd(new Date(row0.date))); r = liveBoard(j, sport).find(x => x.id === row0.id) || row0; } catch (_) { /* keep the last */ } }
        F = indivFinal(sport, r); ended = r.state === "post";
      } else { const j = await getJSON(summaryUrl(sport, row0.slug, row0.id)).catch(() => null); F = j ? parseFinal(j, sport) : null; ended = !!F?.done; }
      if (!on) return;
      if (!F) { if (!d) setErr("Couldn't load this game's box score from the scores routes. Retrying."); if (live) timer = setTimeout(pull, 30000); return; }
      setErr(null); setRow(r);
      if (live) setD({ F, live: !ended });
      else { const rec = await trackRecordFor(sport, r).catch(() => null); if (on) setD({ F, rec, R: finalRundown(F, sport, rec, LEARNED), review: algoReview(F, sport, rec, LEARNED) }); }
      setAt(new Date());
      if (live && !ended) timer = setTimeout(pull, 30000);
    };
    pull();
    return () => { on = false; clearTimeout(timer); };
  }, [sport, row0.id, live]);
  const cfg = SPORT_CFG[sport], isLive = live && d?.live !== false;
  return <Shell status={live ? (isLive ? "live box score" : "final") : "final report"}>
    <div style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", alignItems: "center", gap: 12, marginTop: 16 }}>
      <button onClick={onBack} style={btnStyle()}>◂ BACK</button>
      <div style={{ textAlign: "right", fontFamily: F.d, fontSize: "clamp(14px,4vw,18px)", letterSpacing: 3, color: "#fff", textShadow: `0 0 14px ${(live ? NEON.red : NEON.green)}66` }}>{live ? "BOX SCORE" : "FINAL REPORT"}</div>
    </div>
    {live && <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 10, alignItems: "center", marginTop: 12, fontSize: 11, color: T.dim }}>
      <span>{isLive ? <><span style={{ color: NEON.red, animation: "blink 1.6s infinite" }}>●</span> Live · updates every 30 seconds{at ? ` · last ${at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" })}` : ""}</> : "This game is over."}</span>
      {onSim && isLive && <button onClick={onSim} style={{ ...btnStyle(), whiteSpace: "nowrap" }}>SIMULATE ▸</button>}
    </div>}
    {err && <Panel color={NEON.red}><div style={{ fontSize: 13, color: "#FF8095" }}>{err}</div></Panel>}
    {!d && !err && <Panel><div style={{ fontSize: 12, color: T.dim }}>Loading the box score…</div></Panel>}
    {d && <>
      <ScorePanel F={d.F} sport={sport} row={row} live={isLive}/>
      {!live && <><Panel title="GAME RUNDOWN" right={cfg.label}>
        {d.R.paras.map((p, i) => <p key={i} style={{ margin: i ? "10px 0 0" : 0, fontSize: 13, lineHeight: 1.7, color: T.ink }}>{keepScores(p)}</p>)}
      </Panel>
      <Panel title="THE ALGO'S CALL" right={d.rec?.late ? (d.rec.fresh ? "rebuilt from pre-game data" : "rebuilt · graded") : d.rec?.result ? "graded" : d.rec ? "grading soon" : "no call"} color={T.chrome}>
        {d.rec && <AlgoTiles F={d.F} rec={d.rec} sport={sport}/>}
        {d.review?.length ? <ReviewSections sections={d.review}/>
          : d.R.algo.map((p, i) => <p key={i} style={{ margin: i || d.rec ? "10px 0 0" : 0, fontSize: 12, lineHeight: 1.7, color: i === d.R.algo.length - 1 && /^What it learns/.test(p) ? T.chrome : T.ink }}>{keepScores(p)}</p>)}
      </Panel></>}
      {teamStatRows(d.F, sport).length > 0 && <TeamStatsPanel F={d.F} sport={sport}/>}
      {d.F.scoring.length > 0 && !["NBA", "WNBA", "CBB", "CBBW"].includes(sport) && <ScoringPanel F={d.F} sport={sport}/>}
      {(d.F.players.away.length > 0 || d.F.players.home.length > 0) && <Panel title="PLAYER STATS" right="tap a player for every stat">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", border: `1px solid ${T.line}` }}>
          {[["away", d.F.away], ["home", d.F.home]].map(([k, t]) => <button key={k} onClick={() => setSide(k)} style={{ padding: "10px 6px", border: "none", borderBottom: `2px solid ${side === k ? T.chrome : "transparent"}`, background: side === k ? "rgba(143,0,255,0.18)" : "none", color: side === k ? "#fff" : T.dim, fontFamily: F.d, fontSize: 12, letterSpacing: 1, cursor: "pointer", overflowWrap: "anywhere" }}>{t.abbr || initialName(t.name)}</button>)}
        </div>
        {d.F.players[side].map((g, i) => <BoxTable key={`${side}${i}`} g={g} sport={sport}/>)}
        {!d.F.players[side].length && <div style={{ fontSize: 12, color: T.dim, marginTop: 10 }}>No player stats posted for this side.</div>}
      </Panel>}
    </>}
  </Shell>;
}
function ScorePanel({ F: G, sport, row, live = false }) {
  const A = G.away, H = G.home, n = Math.max(A.lines.length, H.lines.length), mlb = sport === "MLB", ind = isIndiv(sport);
  const extra = mlb ? [["R", "score"], ["H", "hits"], ["E", "errors"]] : [["T", "score"]];
  const cols = `minmax(44px,auto) repeat(${n},minmax(0,1fr))${ind ? "" : ` repeat(${extra.length},minmax(22px,auto))`}`;
  const cell = (v, bold, c) => <span style={{ textAlign: "center", fontFamily: F.d, fontSize: 12, fontWeight: bold ? 700 : 500, color: c || (bold ? "#fff" : T.dim), whiteSpace: "nowrap" }}>{v ?? ""}</span>;
  const team = (t, k) => <div key={k} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 12, alignItems: "center", padding: "6px 0" }}>
    <div style={{ minWidth: 0 }}>
      <div style={{ fontFamily: F.d, fontSize: 15, fontWeight: 700, color: t.win || live ? "#fff" : T.dim, overflowWrap: "anywhere" }}>{t.abbr ? <>{t.abbr} <span style={{ fontFamily: F.m, fontSize: 12, fontWeight: 400, color: T.dim }}>{t.name}</span></> : t.name}{t.win && !live && <span style={{ color: NEON.green }}> ✓</span>}</div>
      {t.rec && <div style={{ fontSize: 11, color: T.faint, marginTop: 2 }}>{t.rec}</div>}
    </div>
    <span style={{ fontFamily: F.d, fontSize: 30, fontWeight: 900, color: t.win || live ? "#fff" : T.dim, textShadow: live ? `0 0 12px ${NEON.red}55` : t.win ? `0 0 12px ${NEON.green}66` : "none" }}>{t.score ?? ""}</span>
  </div>;
  return <Panel title={live ? `● LIVE · ${String(row.detail || G.detail || "").toUpperCase()}` : `FINAL${G.detail && !/^(final|ft)$/i.test(G.detail) ? ` · ${G.detail.replace(/^final\s*\/?\s*/i, "").toUpperCase()}` : ""}`} right={[ind || manyLeagues(sport) ? row.league : cfgLabel(sport), etDayLabel(row.date)].filter(Boolean).join(" · ")} color={live ? NEON.red : NEON.green}>
    {team(A, "a")}{team(H, "h")}
    {n > 0 && <div style={{ marginTop: 10, borderTop: `1px solid ${T.line}`, paddingTop: 10, display: "grid", gridTemplateColumns: cols, rowGap: 6, columnGap: 4, alignItems: "center" }}>
      <span style={{ fontSize: 10, color: T.faint }}>{ind ? (sport === "Tennis" ? "SET" : "RD") : ""}</span>
      {Array.from({ length: n }, (_, i) => <span key={i} style={{ textAlign: "center", fontSize: 10, color: T.faint }}>{i + 1}</span>)}
      {!ind && extra.map(([l]) => <span key={l} style={{ textAlign: "center", fontSize: 10, color: T.faint }}>{l}</span>)}
      {[A, H].map((t, r) => [
        <span key={`n${r}`} style={{ fontFamily: F.d, fontSize: 11, color: t.win ? "#fff" : T.dim, overflowWrap: "anywhere" }}>{t.abbr || initialName(t.name).split(" ").slice(-1)[0]}</span>,
        ...Array.from({ length: n }, (_, i) => <Fragment key={`c${r}${i}`}>{cell(t.lines[i], false)}</Fragment>),
        ...(!ind ? extra.map(([l, f]) => <Fragment key={`e${r}${l}`}>{cell(t[f], l === "R" || l === "T", t.win && (l === "R" || l === "T") ? "#fff" : undefined)}</Fragment>) : []),
      ])}
    </div>}
  </Panel>;
}
const cfgLabel = sp => SPORT_CFG[sp]?.label || sp;
// the post-game review, section by section (mirrors the pre-game rundown); the first and last sections open by default
function ReviewSections({ sections }) {
  const [open, setOpen] = useState(() => ({ 0: true, [sections.length - 1]: true }));
  return <div style={{ display: "grid", gap: 6, marginTop: 12 }}>
    {sections.map((x, i) => <div key={i} style={{ border: `1px solid ${T.line}`, background: "rgba(9,2,17,.45)" }}>
      <button onClick={() => setOpen(o => ({ ...o, [i]: !o[i] }))} style={{ width: "100%", display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8, alignItems: "center", padding: "9px 10px", border: "none", background: "none", color: open[i] ? "#fff" : T.ink, fontFamily: F.d, fontSize: 11, letterSpacing: 1.5, textAlign: "left", cursor: "pointer" }}>
        <span>{x.title.toUpperCase()}</span><span style={{ color: T.chrome }}>{open[i] ? "▴" : "▾"}</span>
      </button>
      {open[i] && <div style={{ padding: "0 10px 10px" }}>{x.body.split("\n\n").map((p, k) => <p key={k} style={{ margin: k ? "8px 0 0" : 0, fontSize: 12, lineHeight: 1.7, color: T.ink }}>{keepScores(p)}</p>)}</div>}
    </div>)}
  </div>;
}
function AlgoTiles({ F: G, rec, sport }) {
  const tot = rec.p.a + rec.p.h + (rec.p.d || 0), pH = rec.p.h / tot, pA = rec.p.a / tot, W = G.away.win ? "away" : G.home.win ? "home" : null;
  const likes = pH >= pA ? "home" : "away", right = W && W === likes;
  const proj = rec.proj && rec.proj.total > 0 ? { h: (rec.proj.total + rec.proj.margin) / 2, a: (rec.proj.total - rec.proj.margin) / 2 } : null;
  const pick = rec.pick ? rec.plays.find(x => x.key === rec.pick) : null;
  const lab = t => t.abbr || initialName(t.name).split(" ").slice(-1)[0];
  const tiles = [
    ["WINNER CALL", `${lab(likes === "home" ? G.home : G.away)} ${Math.round(Math.max(pH, pA) * 100)}%`, W ? (right ? NEON.green : NEON.red) : T.ink, W ? (right ? "right" : "wrong") : ""],
    proj ? ["PROJECTED", `${lab(G.away)} ${proj.a.toFixed(1)} – ${lab(G.home)} ${proj.h.toFixed(1)}`, T.ink, `actual ${G.away.score}-${G.home.score}`] : null,
    pick ? ["ITS PICK", pick.label, pick.res === "W" ? NEON.green : pick.res === "L" ? NEON.red : T.ink, pick.res ? (pick.res === "W" ? "won" : pick.res === "L" ? "lost" : "push") : "grading"] : ["ITS PICK", "no bet", T.dim, "nothing cleared the bar"],
  ].filter(Boolean);
  return <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 8 }}>
    {tiles.map(([k, v, c, sub]) => <div key={k} style={{ minWidth: 0, border: `1px solid ${T.line}`, background: "rgba(9,2,17,.5)", padding: "9px 10px" }}>
      <div style={{ fontSize: 10, color: T.faint, letterSpacing: 1 }}>{k}</div>
      <div style={{ fontFamily: F.d, fontSize: 13, fontWeight: 700, color: c, marginTop: 4, overflowWrap: "anywhere", lineHeight: 1.35 }}>{v}</div>
      {sub && <div style={{ fontSize: 10, color: T.dim, marginTop: 3 }}>{sub}</div>}
    </div>)}
  </div>;
}
function TeamStatsPanel({ F: G, sport }) {
  const rows = teamStatRows(G, sport), lab = t => t.abbr || initialName(t.name);
  return <Panel title="TEAM STATS" right={`${lab(G.away)} · ${lab(G.home)}`}>
    {rows.map((r, i) => <div key={r.key} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1.6fr) minmax(0,1fr)", gap: 8, alignItems: "baseline", padding: "6px 0", borderTop: i ? `1px solid ${T.line}` : "none" }}>
      <span style={{ fontFamily: F.d, fontSize: 13, color: AWAY_DEF, overflowWrap: "anywhere" }}>{r.a}</span>
      <span style={{ fontSize: 11, color: T.dim, textAlign: "center", lineHeight: 1.4 }}>{r.label}</span>
      <span style={{ fontFamily: F.d, fontSize: 13, color: HOME_DEF, textAlign: "right", overflowWrap: "anywhere" }}>{r.h}</span>
    </div>)}
  </Panel>;
}
function ScoringPanel({ F: G, sport }) {
  const lab = s => (s === "away" ? G.away.abbr || G.away.short : G.home.abbr || G.home.short);
  const per = sport === "NHL" ? "P" : sport === "MLB" ? "" : "Q";
  return <Panel title={sport === "Soccer" ? "GOALS & CARDS" : "SCORING"} right={`${G.scoring.length} ${sport === "Soccer" ? "events" : "plays"}`}>
    {G.scoring.map((e, i) => <div key={i} style={{ display: "grid", gridTemplateColumns: "auto auto minmax(0,1fr)", gap: 10, alignItems: "baseline", padding: "6px 0", borderTop: i ? `1px solid ${T.line}` : "none" }}>
      <span style={{ fontFamily: F.d, fontSize: 11, color: e.side === "away" ? AWAY_DEF : HOME_DEF, whiteSpace: "nowrap" }}>{lab(e.side)}</span>
      <span style={{ fontSize: 11, color: T.faint, whiteSpace: "nowrap" }}>{sport === "Soccer" ? e.when : `${e.period ? (per ? `${per}${e.period}` : ord2(e.period)) : ""}${e.when ? ` ${e.when}` : ""}`}</span>
      <span style={{ fontSize: 12, color: T.ink, lineHeight: 1.5, overflowWrap: "anywhere" }}>{sport === "Soccer" ? `${e.kind === "red card" ? "🟥 " : "⚽ "}${e.who}${e.kind === "own goal" ? " (own goal)" : e.kind === "penalty" ? " (pen)" : e.kind === "penalty missed" ? " (pen missed)" : ""}` : e.text}{e.as != null && e.hs != null ? <span style={{ color: T.dim }}> · {e.as}-{e.hs}</span> : null}</span>
    </div>)}
  </Panel>;
}
const ord2 = k => `${k}${k % 100 >= 11 && k % 100 <= 13 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[k % 10] || "th"}`;
// one stat group: as many columns as fit the screen, most telling first; tap a player for the full line
function BoxTable({ g, sport }) {
  const ref = useRef(null), [w, setW] = useState(360), [open, setOpen] = useState(null);
  useEffect(() => { const el = ref.current; if (!el) return; const fit = () => setW(el.clientWidth || 360); fit(); if (typeof ResizeObserver === "undefined") return; const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect(); }, []);
  const order = colOrder(sport, g.name, g.labels);
  const width = i => Math.ceil(Math.max(String(g.labels[i]).length, ...g.rows.map(r => String(r.stats[i] ?? "").length), g.totals ? String(g.totals[i] ?? "").length : 0) * 7.3 + 8);
  const nameMin = w < 400 ? 104 : 140, gap = 4;
  const shown = [];
  let used = nameMin;
  for (const i of order) { const cw = width(i); if (used + cw + gap > w) break; shown.push(i); used += cw + gap; }
  const cols = `minmax(${nameMin}px,1fr) ${shown.map(i => `${width(i)}px`).join(" ")}`;
  const hidden = order.length - shown.length;
  return <div ref={ref} style={{ marginTop: 14 }}>
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8, alignItems: "baseline", marginBottom: 6 }}>
      <span style={{ fontFamily: F.d, fontSize: 11, letterSpacing: 2, color: T.chrome }}>{groupTitle(g.name).toUpperCase()}</span>
      {hidden > 0 && <span style={{ fontSize: 10, color: T.faint }}>+{hidden} more per player</span>}
    </div>
    <div style={{ display: "grid", gridTemplateColumns: cols, columnGap: gap, fontSize: 10, color: T.faint, padding: "0 0 4px", borderBottom: `1px solid ${T.line}` }}>
      <span/>{shown.map(i => <span key={i} style={{ textAlign: "right" }}>{g.labels[i]}</span>)}
    </div>
    {g.rows.map((r, k) => <div key={k}>
      <button onClick={() => setOpen(open === k ? null : k)} style={{ display: "grid", gridTemplateColumns: cols, columnGap: gap, alignItems: "baseline", width: "100%", padding: "6px 0", border: "none", borderBottom: `1px solid ${T.line}`, background: open === k ? "rgba(143,0,255,.12)" : "none", cursor: "pointer", textAlign: "left", fontFamily: F.m }}>
        <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12, color: r.starter ? "#fff" : T.ink }}>{initialName(r.name)}{r.pos && <span style={{ color: T.faint, fontSize: 10 }}> {r.pos}</span>}</span>
        {shown.map(i => <span key={i} style={{ textAlign: "right", fontSize: 12, color: T.ink, fontVariantNumeric: "tabular-nums" }}>{r.stats[i]}</span>)}
      </button>
      {open === k && <div style={{ padding: "8px 0 10px", borderBottom: `1px solid ${T.line}` }}>
        <div style={{ fontSize: 12, color: "#fff", marginBottom: 6 }}>{r.name}{r.pos ? ` · ${r.pos}` : ""}{r.starter ? " · starter" : r.sub ? " · came on" : ""}</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {order.map(i => <span key={i} style={{ padding: "3px 7px", border: `1px solid ${T.line}`, fontSize: 11, color: T.dim, whiteSpace: "nowrap" }}>{g.labels[i]} <b style={{ color: T.ink }}>{r.stats[i]}</b></span>)}
        </div>
      </div>}
    </div>)}
    {g.totals && g.totals.some(v => v) && <div style={{ display: "grid", gridTemplateColumns: cols, columnGap: gap, padding: "6px 0", fontSize: 12, color: T.dim }}>
      <span>Team</span>{shown.map(i => <span key={i} style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{g.totals[i]}</span>)}
    </div>}
  </div>;
}

// ---- where you are, kept for this browser tab: a refresh comes back to the same screen (and the same tab inside it) ----
const ROUTE_SS = "bb.route";
const readRoute = () => { try { const r = JSON.parse(sessionStorage.getItem(ROUTE_SS) || "null"); return r && typeof r === "object" && SPORT_CFG[r.sport] ? r : null; } catch (_) { return null; } };
const saveRoute = r => { try { sessionStorage.setItem(ROUTE_SS, JSON.stringify(r)); } catch (_) { /* nothing kept */ } };
const ssGet = (k, d) => { try { return sessionStorage.getItem(k) ?? d; } catch (_) { return d; } };
const ssSet = (k, v) => { try { sessionStorage.setItem(k, v); } catch (_) { /* fine */ } };
// screens that come back as they are; the rest are re-opened (a slate or a sim is re-run)
const ROUTE_NOW = new Set(["setup", "bets", "tools", "final", "box"]), ROUTE_RERUN = { slate: "slateLoading", best: "slateLoading", indiv: "slateLoading", indivBest: "slateLoading", ready: "loading", indivMatch: "slateLoading" };

export default function App() {
  const boot = useRef(undefined);
  if (boot.current === undefined) boot.current = readRoute();
  useEffect(()=>{try{document.title="Bobby's Boardroom";}catch(_){/* no document */}},[]);
  // anyone with their Kalshi key on this device: their open Kalshi positions are synced as tickets when the site opens
  // ...and every minute on any page, and the moment the tab comes back to the front
  useEffect(()=>{ if(typeof location==="undefined"||!/^https?:$/.test(location.protocol)&&!window.__api) return;
    let key=null, timer=null, alive=true;
    const run=()=>{ if(key&&!document.hidden) syncKalshi(key).catch(()=>{}); };
    api("GET","me").then(j=>j.username?savedKey(j.username):null).then(k=>{ if(!alive||!k) return; key=k; run(); timer=setInterval(run,60000); }).catch(()=>{});
    const vis=()=>{ if(!document.hidden) run(); };
    document.addEventListener("visibilitychange",vis); window.addEventListener("focus",vis);
    return ()=>{ alive=false; clearInterval(timer); document.removeEventListener("visibilitychange",vis); window.removeEventListener("focus",vis); }; },[]);
  const B=boot.current;
  const [phase,setPhase]=useState(()=>!B?"setup":ROUTE_NOW.has(B.phase)&&(!["final","box"].includes(B.phase)||B.finalRow)?B.phase:ROUTE_RERUN[B.phase]||"setup");
  const [sport,setSport]=useState(B?.sport||"MLB");
  const [league,setLeague]=useState(B?.league||null);
  const [awayInput,setAwayInput]=useState(B?.away||"");
  const [homeInput,setHomeInput]=useState(B?.home||"");
  const [isNeutral,setIsNeutral]=useState(!!B?.neutral);
  const [matchData,setMatchData]=useState(null);
  const [simResult,setSimResult]=useState(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState(null);
  const [slateRec,setSlateRec]=useState(null);
  const [slateErr,setSlateErr]=useState(null);
  const [slateStatus,setSlateStatus]=useState("");
  const [refreshing,setRefreshing]=useState(false);
  const [backTo,setBackTo]=useState(null);
  const [trackVer,setTrackVer]=useState(0);
  const [indiv,setIndiv]=useState(null);
  const [indivMatch,setIndivMatch]=useState(null);
  const [finalRow,setFinalRow]=useState(B?.finalRow||null);
  const [toolsTab,setToolsTab]=useState(B?.toolsTab||"book");
  const pickSport=(sp,lg=null)=>{setSport(sp);setLeague(lg||null);};
  const [layout,setLayout0]=useState(layoutPref), setLayout=v=>{setLayout0(v);try{localStorage.setItem(LAYOUT_LS,v);}catch(_){/* this visit only */}};
  const wideQ=()=>typeof window!=="undefined"&&window.matchMedia?window.matchMedia("(min-width:1000px)").matches:true;
  const [wideNow,setWideNow]=useState(wideQ);
  useEffect(()=>{if(typeof window==="undefined"||!window.matchMedia)return;const m=window.matchMedia("(min-width:1000px)"),f=()=>setWideNow(m.matches);m.addEventListener?m.addEventListener("change",f):m.addListener(f);return()=>{m.removeEventListener?m.removeEventListener("change",f):m.removeListener(f);};},[]);
  const openBets=tab=>{if(tab)ssSet("bb.betsTab",tab);setPhase("bets");};
  // remember where this tab is (a refresh comes back here); loading screens keep the screen they're loading
  useEffect(()=>{
    if(phase==="loading"||phase==="slateLoading")return;
    saveRoute({phase,sport,league,away:awayInput,home:homeInput,neutral:isNeutral,toolsTab,finalRow:phase==="final"||phase==="box"?finalRow:null,backTo,
      ...(phase==="indivMatch"&&indivMatch?{from:indivMatch.from||null,fromSlate:!!indivMatch.match&&!!indivMatch.from}:{})});
  },[phase,sport,league,awayInput,homeInput,isNeutral,toolsTab,finalRow,backTo,indivMatch]);
  // Lineups: while a game hasn't started and a side's lineup isn't posted yet, check the game every 90 seconds;
  // the moment it's posted, the matchup is re-pulled with it and re-simulated.
  const [lineupNote,setLineupNote]=useState(null);
  useEffect(()=>{
    const ref=matchData?.gameRef;
    if(phase!=="ready"||!ref?.id||ref.state!=="pre"||(ref.posted.away&&ref.posted.home))return;
    let stop=false;
    const tick=async()=>{
      try{
        const L=parseLineups(await getJSON(summaryUrl(ref.sport,ref.league,ref.id)));
        const fresh=[["away",matchData.away],["home",matchData.home]].some(([k,t])=>!ref.posted[k]&&L[t.espnId]?.official);
        if(!fresh||stop)return;
        const data=await fetchMatchup(ref.sport,ref.q.away,ref.q.home,ref.q.neutral);
        if(stop)return;
        const sim=runSimulations(data.home,data.away,ref.sport,data,10000,{neutral:ref.q.neutral});
        setMatchData(data);setSimResult(sim);
        setLineupNote(`Lineups posted at ${new Date().toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"})}: the simulation was re-run with them.`);
      }catch(_){/* try again next tick */}
    };
    const iv=setInterval(tick,90000);
    return()=>{stop=true;clearInterval(iv);};
  },[phase,matchData]);
  useEffect(()=>{if(phase!=="ready")setLineupNote(null);},[phase]);
  // Results are tracked and graded in the background by the data job; the page only reads what it learned.
  // Browser back button: the home screen is the one history entry under the app; every other screen sits on a single
  // entry above it, so Back from anywhere (however deep) lands on the home screen instead of leaving the site.
  useEffect(()=>{
    try{ if(!history.state||!history.state.bb) history.replaceState({bb:"home"},""); }catch(_){/* no history */}
    const onPop=e=>{ if(!e.state||e.state.bb==="home"){ setPhase("setup"); setSlateErr(null); setError(null); setBackTo(null); } };
    window.addEventListener("popstate",onPop);
    return ()=>window.removeEventListener("popstate",onPop);
  },[]);
  useEffect(()=>{
    try{
      const inner=history.state&&history.state.bb==="inner";
      if(phase!=="setup"&&!inner) history.pushState({bb:"inner"},"");
      else if(phase==="setup"&&inner) history.back();          // went home with an in-app button: drop the extra entry
    }catch(_){/* no history */}
  },[phase]);
  useEffect(()=>{try{localStorage.removeItem(TRACK_LS);}catch(_){/* none */}Promise.all([loadLearned(),loadKalshiNow().catch(()=>null)]).then(()=>setTrackVer(v=>v+1)).catch(()=>{});},[]);

  // One ranking per scan: SLATE, BEST OF SLATE and the way back from a full sim all read the same result.
  const ranked=useMemo(()=>{
    if(!slateRec)return null;
    try{return rankSlate(slateRec.data.games,slateRec.data.sport);}catch(e){return{error:e.message||"Could not rank the slate."};}
  },[slateRec,trackVer]);
  const slateInfo=useMemo(()=>{const h=peekSlate(slateIdOf(sport,league));return h?{age:Math.max(0,Math.round((Date.now()-h.t)/60000))}:null;},[sport,league,phase,slateRec]);

  async function openIndiv(best,force=false){
    setSlateErr(null);setError(null);
    if(!force&&indiv&&indiv.sport===sport&&(indiv.league||null)===(league||null)&&Date.now()-indiv.t<SLATE_TTL_MS){setPhase(best?"indivBest":"indiv");return;}
    const onScreen=phase==="indiv"||phase==="indivBest";
    if(onScreen)setRefreshing(true);else setPhase("slateLoading");
    try{const r=await fetchIndiv(sport,league);setIndiv(r);setPhase(best?"indivBest":"indiv");}
    catch(e){setSlateErr(e.message||"Couldn't load today's board. Try again.");setPhase(onScreen?phase:"setup");}
    finally{setRefreshing(false);}
  }
  async function openSlate(view,force=false){
    if(isIndiv(sport))return openIndiv(view==="best",force);
    const onScreen=phase==="slate"||phase==="best";
    setSlateErr(null);setError(null);setSlateStatus("");
    if(!force){const hit=peekSlate(slateIdOf(sport,league));if(hit){setSlateRec(hit);setPhase(view);return;}}
    if(force&&onScreen)setRefreshing(true);else setPhase("slateLoading");
    try{
      const rec=await getSlate(onScreen&&slateRec?slateIdOf(slateRec.data.sport,slateRec.data.league):slateIdOf(sport,league),{force,onRetry:r=>setSlateStatus(`API busy or rate limited. Retrying in ${Math.round(r.waitMs/1000)}s (${r.attempt}/${r.retries})`)});
      setSlateRec(rec);setPhase(view);
    }catch(e){
      setSlateErr(e.message||"Slate scan failed. Try again.");
      setPhase(onScreen?view:"setup");
    }finally{setRefreshing(false);}
  }

  async function handleFetch(ov) {
    const o=ov&&typeof ov.away==="string"?ov:null;   // a click passes the event object; slate rows pass overrides
    const sp=o&&o.sport?o.sport:sport,a=(o?o.away:awayInput).trim(),h=(o?o.home:homeInput).trim(),n=o?!!o.neutral:isNeutral;
    if(o){setAwayInput(a);setHomeInput(h);setIsNeutral(n);if(sp!==sport)setSport(sp);}else setBackTo(null);
    if(isIndiv(sp)){
      setLoading(true);setError(null);setPhase("slateLoading");
      try{setIndivMatch(await indivMatchup(sp,a,h,o&&o.row||null));setPhase("indivMatch");}
      catch(e){setError(e.message||"Couldn't find those two.");setPhase("setup");}
      finally{setLoading(false);}
      return;
    }
    setLoading(true); setError(null); setPhase("loading");
    try {
      const data = await fetchMatchup(sp, a, h, n);
      setMatchData(data);
      // Auto-simulate immediately — no button needed
      const sim = runSimulations(data.home, data.away, sp, data, 10000, { neutral: n });
      setSimResult(sim);
      setPhase("ready");
    } catch(e) {
      setError(e.message||"Failed to load data. Check team names and try again.");
      setPhase(o&&o.from?o.from:"setup");
    } finally {
      setLoading(false);
    }
  }
  // after a refresh: what was on screen is opened again (a slate re-read from its cache or re-scanned, a sim re-run)
  useEffect(()=>{
    const b=boot.current;
    if(!b||!ROUTE_RERUN[b.phase])return;
    if(b.phase==="slate"||b.phase==="best")openSlate(b.phase);
    else if(b.phase==="indiv"||b.phase==="indivBest")openIndiv(b.phase==="indivBest");
    else if(b.phase==="indivMatch"&&b.fromSlate)openIndiv(b.from==="indivBest");
    else if((b.phase==="ready"||b.phase==="indivMatch")&&b.away&&b.home)handleFetch({away:b.away,home:b.home,neutral:!!b.neutral,sport:b.sport});
    else setPhase("setup");
  },[]);
  const runFull=(row,from)=>{setBackTo(from);handleFetch({away:row.md.away.name,home:row.md.home.name,neutral:row.neutral,sport:slateRec.data.sport,from});};

  // every screen but Bet Slips carries the corner slip (picks added with +)
  const screen=()=>{
    if ((phase==="indiv"||phase==="indivBest")&&indiv) return <IndivSlateScreen res={indiv} best={phase==="indivBest"} refreshing={refreshing} onSim={indiv.sport==="Tennis"?m=>{setIndivMatch({sport:"Tennis",match:m,fit:indiv.fit,from:phase});setPhase("indivMatch");}:null} onBack={()=>setPhase("setup")} onRefresh={()=>openIndiv(phase==="indivBest",true)} onToggle={()=>setPhase(phase==="indiv"?"indivBest":"indiv")}/>;
    if (phase==="indivMatch"&&indivMatch) return indivMatch.sport==="Tennis"?<TennisSimScreen res={indivMatch} onBack={()=>setPhase(indivMatch.from||"setup")} onReset={()=>setPhase("setup")}/>:<IndivMatchScreen res={indivMatch} onBack={()=>setPhase("setup")}/>;
    if (phase==="bets") return <BetSlipsScreen onBack={()=>setPhase("setup")} onTools={()=>{setToolsTab("kalshi");setPhase("tools");}}/>;
    if (phase==="tools") return <ToolsScreen start={toolsTab} onTab={setToolsTab} onBack={()=>setPhase("setup")}/>;
    if (phase==="final"&&finalRow) return <FinalScreen sport={finalRow.sport} row={finalRow.row} onBack={()=>setPhase("setup")}/>;
    if (phase==="box"&&finalRow) { const r=finalRow.row; return <FinalScreen live sport={finalRow.sport} row={r} onBack={()=>setPhase("setup")} onSim={()=>handleFetch({away:r.away.full||r.away.name,home:r.home.full||r.home.name,neutral:false,sport:finalRow.sport,row:r})}/>; }
    if (phase==="loading") return <LoadingScreen awayName={awayInput} homeName={homeInput} sport={sport}/>;
    if (phase==="slateLoading") return <SlateLoading sport={sport} status={slateStatus}/>;
    if ((phase==="slate"||phase==="best")&&slateRec&&ranked&&!ranked.error) {
      const meta={t:slateRec.t,slateDate:slateRec.data.slateDate,sources:slateRec.data.sources};
      const common={ranked,sport:slateRec.data.sport,meta,refreshing,err:slateErr||error,
        onRefresh:()=>openSlate(phase,true),onRunFull:r=>runFull(r,phase),onBack:()=>{setPhase("setup");setSlateErr(null);setError(null);}};
      return phase==="slate"?<SlateScreen {...common} onBest={()=>setPhase("best")}/>:<BestPickScreen {...common} onSlate={()=>setPhase("slate")}/>;
    }
    if (phase==="ready"&&matchData&&simResult) return <SimScreen lineupNote={lineupNote} matchData={matchData} simResult={simResult} sport={sport} isNeutral={isNeutral} onBack={backTo&&ranked&&!ranked.error?()=>setPhase(backTo):null} onReset={()=>{setPhase("setup");setMatchData(null);setSimResult(null);setBackTo(null);}}/>;
    return <SetupScreen sport={sport} league={league} onPickSport={pickSport} layout={layout} setLayout={setLayout} onBetsTab={openBets} onToolsKalshi={()=>{setToolsTab("kalshi");setPhase("tools");}} awayInput={awayInput} setAwayInput={setAwayInput} homeInput={homeInput} setHomeInput={setHomeInput} isNeutral={isNeutral} setIsNeutral={setIsNeutral} onFetch={handleFetch} loading={loading} error={error}
      onSlate={()=>openSlate("slate")} onBest={()=>openSlate("best")} onBets={()=>openBets("slip")} onTools={()=>{setToolsTab("book");setPhase("tools");}} onFinal={r=>{setFinalRow({sport,row:r});setPhase("final");}} onBox={r=>{setFinalRow({sport,row:r});setPhase("box");}} slateInfo={slateInfo} slateBusy={false} slateErr={slateErr||(ranked&&ranked.error)||null}
      onPick={r=>handleFetch({away:r.away.full||r.away.name,home:r.home.full||r.home.name,neutral:false,sport,row:r})}/>;
  };
  const pageSlip=phase==="setup"&&PAGE_SLIP.has(layout)&&wideNow;
  return <>{screen()}<BetTicker/>{phase!=="bets"&&!pageSlip&&<SlipDock onOpen={()=>openBets("slip")}/>}</>;
}
