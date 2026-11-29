# Backtest of candidate blender techniques on the site's own graded games (data/track), walk-forward.
# Techniques: market (power no-vig), sim (logged p), Elo (margin-of-victory Elo over the season's results log, seeded
# from last season's point differential), Pythagorean log5 (pre-game points for / against logged in the record).
import json, math, collections, datetime, sys, os
from load import games, dec, REPO
from devig import power
lg=lambda p: math.log(max(1e-6,min(1-1e-6,p))/(1-max(1e-6,min(1-1e-6,p))))
sg=lambda z: 1/(1+math.exp(-z))
EPOCH=datetime.date(1970,1,1)
dnum=lambda s: (datetime.date.fromisoformat(s)-EPOCH).days
ELO={ # K, home edge (elo pts), points per 100 elo (for margins), MOV style, seed scale (elo per point of last-season margin)
 'NBA':(20,70,3.5,'pts',28),'CBB':(25,85,4.0,'pts',22),'CBBW':(25,85,4.0,'pts',22),'NFL':(20,48,3.6,'pts',25),'CFB':(25,60,4.4,'pts',14),
 'NHL':(8,30,0.3,'goals',120),'Soccer':(20,60,0.35,'goals',90)}
PYX={'NBA':14,'CBB':11.5,'CBBW':10,'NFL':2.37,'CFB':2.6,'NHL':2.05,'Soccer':1.35}
def mov(m, ed, style):
    m=abs(m)
    if style=='pts': return ((m+3)**0.8)/(7.5+0.006*ed)
    return math.log(m+1)+0.5 if m>0 else 0.5
def elo_book(sp):
    R=json.load(open(f'{REPO}/data/results/{sp}.json')); H=json.load(open(f'{REPO}/data/history/{sp}.json'))
    K,HFA,PP,style,SEED=ELO[sp]; season=R.get('season')
    book={}   # (day, homeAbbr, awayAbbr) -> pre-game elo diff (home - away, incl. home edge)
    for slug,L in R['leagues'].items():
        t=L.get('t',{}); rows=sorted(L['g'].values(), key=lambda r:r[0])
        E={}
        def seed(tid):
            rs=[r for r in H['teams'].get(str(tid),[]) if r[0]<season and r[1]>=8]
            if not rs: return 1500.0
            r=rs[-1]; return 1500.0+SEED*((r[2]-r[3]))*(0.67)     # last season's margin per game, regressed a third
        for r in rows:
            d,hid,aid,hs,as_,neu=r[0],r[1],r[2],r[3],r[4],r[5]
            for x in (hid,aid):
                if x not in E: E[x]=seed(x)
            diff=E[hid]-E[aid]+(0 if neu else HFA)
            ha,aa=t.get(str(hid),''),t.get(str(aid),'')
            book[(d,ha,aa)]=diff
            if hs is None or as_ is None: continue
            exp=1/(1+10**(-diff/400)); res=1 if hs>as_ else 0 if hs<as_ else 0.5
            k=K*mov(hs-as_, diff if hs>as_ else -diff, style)
            E[hid]+=k*(res-exp); E[aid]-=k*(res-exp)
    return book
def pyth(sp, tm):
    if not tm or tm[0] is None or tm[1] is None or tm[0]<=0 or tm[1]<=0: return None
    x=PYX[sp]; gp=tm[2] or 0; p=tm[0]**x/(tm[0]**x+tm[1]**x)
    w=gp/(gp+6); return 0.5+(p-0.5)*w
def log5(a,b): return a*(1-b)/(a*(1-b)+b*(1-a))
rows=collections.defaultdict(list)
books={sp:elo_book(sp) for sp in ELO}
for g in games():
    sp=g['sport']
    if sp not in ELO or not g.get('result') or not g.get('mkt') or not g.get('p'): continue
    m=g['mkt']; r=g['result']
    if m.get('homeML') is None or m.get('awayML') is None: continue
    three=m.get('drawML') is not None
    q=[1/dec(m['homeML']),1/dec(m['awayML'])]+([1/dec(m['drawML'])] if three else [])
    f=power(q); fh=f[0]; dr=f[2] if three else 0
    y=1 if r['hs']>r['as'] else 0
    if not three and r['hs']==r['as']: continue
    ph,pa,pd=g['p']['h'],g['p']['a'],g['p'].get('d') or 0
    sim=ph if three else ph/(ph+pa)
    d=dnum(g['day']); diff=None
    for dd in (d,d-1,d+1):
        diff=books[sp].get((dd,g['home']['abbr'],g['away']['abbr']))
        if diff is not None: break
    elo=None
    if diff is not None:
        e=1/(1+10**(-diff/400)); elo=e-dr/2 if three else e
        elo=min(0.99,max(0.01,elo))
    pt=g.get('pre',{}).get('tm',{}) if g.get('pre') else {}
    pya,pyh=pyth(sp,pt.get('a')),pyth(sp,pt.get('h'))
    py=None
    if pya and pyh:
        hfa={'NBA':.6,'CBB':.65,'CBBW':.65,'NFL':.57,'CFB':.6,'NHL':.55,'Soccer':.6}[sp]
        b=log5(pyh,pya); b=sg(lg(b)+lg(hfa)) if not g.get('neutral') else b
        py=(b*(1-dr)) if three else b
    rows[sp].append(dict(day=g['day'],y=y,mkt=fh,sim=sim,elo=elo,pyth=py))
json.dump({k:v for k,v in rows.items()},open(os.path.join(os.path.dirname(__file__), 'techrows.json'),'w'))
def ll(S,fn): return -sum(math.log(max(1e-9,fn(x) if x['y'] else 1-fn(x))) for x in S)/len(S)
def fitw(tr, keys):
    # coordinate search for logit-pool weights (sum to 1, >=0) on train
    best=None
    grid=[i/20 for i in range(21)]
    def pool(x,w): return sg(sum(wi*lg(x[k]) for k,wi in zip(keys,w)))
    import itertools
    for comb in itertools.product(grid, repeat=len(keys)-1):
        if sum(comb)>1+1e-9: continue
        w=list(comb)+[1-sum(comb)]
        s=ll(tr,lambda x:pool(x,w))
        if best is None or s<best[0]: best=(s,w)
    return best[1], lambda x,w=best[1]:pool(x,w)
print(f"{'sport':6} {'n':>5} {'cov elo':>7} {'pyth':>5} | test log loss: mkt  sim  elo  pyth | blend(mkt,sim,elo,pyth) weights")
for sp,S in rows.items():
    S=[x for x in S if x['elo'] is not None and x['pyth'] is not None]
    S.sort(key=lambda x:x['day']); n=len(S)
    if n<60: print(sp,n,'too few'); continue
    cut=int(n*.6); tr,te=S[:cut],S[cut:]
    out=[ll(te,lambda x,k=k:x[k]) for k in ['mkt','sim','elo','pyth']]
    w,f=fitw(tr,['mkt','sim','elo','pyth'])
    print(f"{sp:6} {n:5} {len(S):7} {'':>5} | {out[0]:.4f} {out[1]:.4f} {out[2]:.4f} {out[3]:.4f} | {ll(te,f):.4f} w={[round(v,2) for v in w]}")
