# Builds the data files for the "Algorithm performance since Nov 30" dashboard from the Boardroom's graded log
# (data/track) and data/learned.json. Run from the repo root:  python3 scripts/perf_dashboard.py [out_dir]
# Writes sports.json, daily.json, v7.json, edge.json, books.json, live.json, twosided.json and v7daily.json ({rows, meta}). Periods: "before" = Nov 3-29 2026 (fixed), "since" =
# Nov 30 2026 through today (Eastern, America/New_York). The daily scheduled task uploads the eight files to the dashboard.
# Units are flat 1u per play at the logged price. Soccer moneylines are graded three-way (a draw loses).
import json, glob, math, collections, os, sys, datetime, subprocess, re
from zoneinfo import ZoneInfo
ET = ZoneInfo('America/New_York')
REPO = os.getcwd()
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(REPO, 'dist-dashboard')
os.makedirs(OUT, exist_ok=True)
TODAY = datetime.datetime.now(ET).strftime('%Y-%m-%d')
G = {}
for f in glob.glob(REPO + '/data/track/*/*.json'): G.update(json.load(open(f))['games'])
def dec(o): return 1 + o / 100 if o > 0 else 1 + 100 / -o
def grade(pl, a, h, draw3):
    def one(line):
        if pl['market'] == 'ML':
            if pl['side'] == 'draw': d = 1 if a == h else -1
            else:
                d = (h - a) if pl['side'] == 'home' else (a - h)
                if d == 0 and draw3: d = -1
        elif pl['market'] == 'SPR': d = ((h - a) if pl['side'] == 'home' else (a - h)) + line
        else: d = (a + h - line) if pl['side'] == 'over' else (line - (a + h))
        return dec(pl['odds']) - 1 if d > 0 else (-1 if d < 0 else 0)
    line = pl.get('line') or 0
    q = pl.get('line') is not None and abs((pl['line'] * 4) % 2) == 1
    return (one(line - .25) + one(line + .25)) / 2 if q else one(line)
def mkt_home(g):  # market's home win chance, de-vigged, decided games only
    m = g.get('mkt') or {}
    if m.get('homeML') is None or m.get('awayML') is None: return None
    ih, ia = 1 / dec(m['homeML']), 1 / dec(m['awayML'])
    return ih / (ih + ia)
clip = lambda p: min(max(p, 1e-4), 1 - 1e-4)
ll = lambda p, y: -math.log(p if y else 1 - p)
SPORTS = ['Soccer', 'CBB', 'CBBW', 'NBA', 'NHL', 'NFL', 'CFB']
NAME = {'Soccer': 'Soccer', 'CBB': "Men's college hoops", 'CBBW': "Women's college hoops", 'NBA': 'NBA', 'NHL': 'NHL', 'NFL': 'NFL', 'CFB': 'College football'}
PER = {'before': ('2026-11-03', '2026-11-29'), 'since': ('2026-11-30', TODAY)}
S = {(sp, p): collections.defaultdict(float) for sp in SPORTS for p in PER}
daily = collections.defaultdict(float)
for g in G.values():
    r = g.get('result'); sp = g.get('sport')
    if not r or sp not in SPORTS: continue
    per = next((p for p, (lo, hi) in PER.items() if lo <= g['day'] <= hi), None)
    if not per: continue
    a, h, d3 = r['as'], r['hs'], sp == 'Soccer'; s = S[(sp, per)]
    s['games'] += 1
    pk = next((p for p in g.get('plays', []) if p['key'] == g.get('pick')), None)
    if pk and pk.get('odds') is not None:
        u = grade(pk, a, h, d3); s['picks'] += 1; s['units'] += u; s['w'] += u > 0; s['l'] += u < 0
        if per == 'since': daily[g['day']] += u
    if h != a and g.get('p'):
        mp = mkt_home(g)
        if mp is not None:
            y = h > a; ps = clip(g['p']['h'] / (g['p']['h'] + g['p']['a']))
            s['n_ll'] += 1; s['ll_sim'] += ll(ps, y); s['ll_mkt'] += ll(clip(mp), y)
    for e in g.get('entries', []):
        if 'clv' in e: s['clv_n'] += 1; s['clv'] += e['clv']; s['clv_beat'] += e['clv'] > 0
rows = []
for sp in SPORTS:
    b, n = S[(sp, 'before')], S[(sp, 'since')]
    rd = lambda x, k=2: round(x, k)
    rows.append({
        'sport': NAME[sp], 'key': sp,
        'games_since': int(n['games']), 'picks_since': int(n['picks']), 'wins_since': int(n['w']), 'losses_since': int(n['l']),
        'units_since': rd(n['units']), 'roi_since': rd(100 * n['units'] / n['picks'], 1) if n['picks'] else None,
        'picks_before': int(b['picks']), 'units_before': rd(b['units']), 'roi_before': rd(100 * b['units'] / b['picks'], 1) if b['picks'] else None,
        'clv_n': int(n['clv_n']), 'clv_mean': rd(100 * n['clv'] / n['clv_n']) if n['clv_n'] else None,
        'clv_beat': rd(100 * n['clv_beat'] / n['clv_n'], 0) if n['clv_n'] else None,
        'll_games': int(n['n_ll']), 'll_sim': rd(n['ll_sim'] / n['n_ll'], 3) if n['n_ll'] else None, 'll_mkt': rd(n['ll_mkt'] / n['n_ll'], 3) if n['n_ll'] else None,
        'll_gap': rd((n['ll_sim'] - n['ll_mkt']) / n['n_ll'], 3) if n['n_ll'] else None,
    })
cum, drows = 0, []
for day in sorted(daily):
    cum += daily[day]; drows.append({'day': day, 'units': round(daily[day], 2), 'cumulative': round(cum, 2)})
code = open(__file__).read()
sha = subprocess.run(['git', 'rev-parse', '--short', 'HEAD'], capture_output=True, text=True, cwd=REPO).stdout.strip() or '?'
meta = [{'label': 'perf_dashboard.py', 'value': code, 'type': 'code', 'lang': 'python'}, {'label': 'Input', 'value': f'BobbyPalms/bobbys-boardroom data/track/*/*.json and data/learned.json at commit {sha}, through {TODAY}'}]
json.dump({'rows': rows, 'meta': meta}, open(os.path.join(OUT, 'sports.json'), 'w'))
json.dump({'rows': drows, 'meta': meta}, open(os.path.join(OUT, 'daily.json'), 'w'))
# ---- v7: practice and official picks, their closing-line value, and the 50-bet proof each market needs ----
L = json.load(open(REPO + '/data/learned.json')).get('sports', {})
V7S = ['Soccer', 'CBB', 'CBBW', 'NBA', 'NHL', 'NFL', 'CFB', 'Tennis']
NAME['Tennis'] = 'Tennis'
# src/settings.js is the source of truth for the v7 thresholds; fall back to 50 / 0.10 if the file can't be parsed
def setting(k, fb):
    try: return float(re.search(k + r':\s*\{\s*def:\s*([\d.]+)', open(REPO + '/src/settings.js').read()).group(1))
    except (OSError, AttributeError): return fb
PROOF_N, MAX_GAP = int(setting('clvMin', 50)), setting('maxGap', 0.10)
gap_of = lambda e: e.get('mev', e.get('ev'))   # price gap; older entries only have the model EV
v7rows = []
for sp in V7S:
    for mk, mname in [('ML', 'Moneyline'), ('SPR', 'Spread'), ('TOT', 'Total')]:
        es = [(g, e) for g in G.values() if g.get('sport') == sp for e in g.get('entries', []) if e.get('v') == 7 and e.get('market') == mk]
        if sp == 'Tennis' and not es: continue   # only the markets tennis actually has
        gr = [(g, e) for g, e in es if g.get('result') and e.get('res')]
        cl = [e['clv'] for g, e in gr if isinstance(e.get('clv'), (int, float))]
        # proof counts graded entries priced at the books (Kalshi-priced and 10%+ bad listings left out, as the engine does)
        pc = [e['clv'] for g, e in gr if e.get('venue') != 'kalshi' and (gap_of(e) or 0) <= MAX_GAP and isinstance(e.get('clv'), (int, float))]
        n7 = len(pc); m7 = sum(pc) / n7 if n7 else None
        sd = math.sqrt(sum((x - m7) ** 2 for x in pc) / (n7 - 1)) if n7 > 1 else None
        lo95 = m7 - 1.645 * sd / math.sqrt(n7) if sd is not None else None
        proven = n7 >= PROOF_N and m7 >= 0 and lo95 is not None and lo95 > 0
        v7rows.append({'sport': NAME[sp], 'key': f'{sp}-{mk}', 'market': mname, 'logged': len(es), 'practice': sum(1 for _, e in es if e.get('practice')),
            'graded': len(gr), 'units': round(sum(e.get('u') or 0 for _, e in gr), 2), 'clv_n': len(cl), 'clv_mean': round(100 * sum(cl) / len(cl), 2) if cl else None,
            'clv_beat': round(100 * sum(1 for x in cl if x > 0) / len(cl)) if cl else None, 'proof_n': n7, 'proof_needed': PROOF_N,
            'proof_lo95': round(100 * lo95, 2) if lo95 is not None else None, 'proof_proven': proven,
            'status': 'Official' if proven else 'Practice'})
json.dump({'rows': v7rows, 'meta': meta}, open(os.path.join(OUT, 'v7.json'), 'w'))
# ---- Dec 16: where v7's edge comes from (the "Since the change" section) ----
# Every v7 practice entry at a real price (a 10%+ gap is a bad listing, left out as the engine does). For each, the books'
# fair chance when it was logged is rebuilt from the entry (its model EV, price and model-minus-fair edge), so its
# closing-line value splits into the gap it was taken at and how far the books' fair price moved its way before the start.
# Only that movement is the market agreeing with the pick; a gap at a book that is slow to move closes as CLV anyway.
MAJOR = {'DraftKings', 'FanDuel', 'BetMGM', 'Caesars', 'bet365', 'Pinnacle', 'Circa'}
def day_of(ms): return datetime.datetime.fromtimestamp(ms / 1000, ET).strftime('%Y-%m-%d')
P7 = []
for g in G.values():
    seen = {}
    for e in sorted(g.get('entries', []), key=lambda e: e.get('at') or 0):
        if e.get('v') != 7 or not e.get('practice') or (gap_of(e) or 0) > MAX_GAP: continue
        mk = e.get('market'); dup = mk in seen and seen[mk] != e.get('side')     # the other side of a market already logged
        seen.setdefault(mk, e.get('side'))
        x = {'sp': g.get('sport'), 'game': f"{(g.get('away') or {}).get('abbr', '')} @ {(g.get('home') or {}).get('abbr', '')}", 'gday': g.get('day'), 'mk': mk, 'side': e.get('side'),
             'odds': e.get('odds'), 'book': 'Kalshi' if e.get('venue') == 'kalshi' else e.get('book') or 'unknown', 'at': e.get('at') or 0, 'res': e.get('res'), 'u': e.get('u') or 0, 'clv': e.get('clv'), 'dup': dup}
        if all(isinstance(e.get(k), (int, float)) for k in ('pc', 'edge', 'odds')) and isinstance(gap_of(e), (int, float)):
            wc = (gap_of(e) + 1) / dec(e['odds']); f0 = wc - e['edge'] / 100
            x['gap'] = f0 * dec(e['odds']) - 1; x['move'] = (e['pc'] - f0) * 100
        P7.append(x)
def agg(xs):
    gr = [x for x in xs if x['res']]; w = sum(1 for x in gr if x['res'] == 'W'); l = sum(1 for x in gr if x['res'] == 'L'); u = sum(x['u'] for x in gr)
    cl = [x['clv'] for x in gr if isinstance(x.get('clv'), (int, float))]; mv = [x for x in gr if 'move' in x]
    return {'logged': len(xs), 'graded': len(gr), 'wins': w, 'losses': l, 'units': round(u, 2), 'roi': round(100 * u / len(gr), 1) if gr else None,
            'clv_mean': round(100 * sum(cl) / len(cl), 2) if cl else None, 'clv_beat': round(100 * sum(1 for c in cl if c > 0) / len(cl)) if cl else None,
            'gap_mean': round(100 * sum(x['gap'] for x in mv) / len(mv), 2) if mv else None, 'move_mean': round(sum(x['move'] for x in mv) / len(mv), 2) if mv else None,
            'toward_pct': round(100 * sum(1 for x in mv if x['move'] > 0) / len(mv)) if mv else None}
# the old engine's plays since Nov 28 (every logged entry before v7), for comparison
OLD = [{'res': e.get('res'), 'u': e.get('u') or 0, 'clv': e.get('clv')} for g in G.values() for e in g.get('entries', []) if e.get('v') != 7 and (e.get('at') or 0) >= 1795737600000]
LP = [{'sp': g.get('sport'), 'mk': e.get('market'), 'edge': e.get('edge') or 0, 'res': e.get('res'), 'u': e.get('u') or 0, 'at': e.get('at') or 0}
      for g in G.values() for e in g.get('livePrac', []) if e.get('src') == 'books']
BOOKS_ONLY = 1797289200000   # Dec 14 2026, 11 PM UTC: the books-only change went live
edge = [dict(key='old', group='Old engine (Nov 28 to Dec 11)', **agg(OLD)), dict(key='v7', group='v7 practice picks (Dec 12 on)', **agg(P7)),
        dict(key='v7b', group='v7 since books only (Dec 14 on)', **agg([x for x in P7 if x['at'] >= BOOKS_ONLY])),
        dict(key='v7one', group='v7, one side per game only', **agg([x for x in P7 if not x['dup']])),
        dict(key='live', group='Live practice vs the books (Dec 14 on)', **agg(LP))]
for r in edge:
    if r['key'] == 'old': r.update({k: None for k in ('gap_mean', 'move_mean', 'toward_pct')})
json.dump({'rows': edge, 'meta': meta}, open(os.path.join(OUT, 'edge.json'), 'w'))
books = []
for grp, test in [('Major books', lambda b: b in MAJOR), ('Smaller books', lambda b: b not in MAJOR and b != 'Kalshi'), ('Kalshi (before books only)', lambda b: b == 'Kalshi')]:
    xs = [x for x in P7 if test(x['book'])]
    if xs: books.append(dict(key='g-' + grp, kind='group', group=grp, book=grp, **agg(xs)))
for b in sorted({x['book'] for x in P7}, key=lambda b: (-sum(1 for x in P7 if x['book'] == b), b)):
    xs = [x for x in P7 if x['book'] == b]
    books.append(dict(key='b-' + b, kind='book', group='Major books' if b in MAJOR else 'Kalshi (before books only)' if b == 'Kalshi' else 'Smaller books', book=b, **agg(xs)))
json.dump({'rows': books, 'meta': meta}, open(os.path.join(OUT, 'books.json'), 'w'))
live = []
for name, test, order in [('15+ pts', lambda x: x['edge'] >= 15, 1), ('10 to 15 pts', lambda x: 10 <= x['edge'] < 15, 2), ('5 to 10 pts', lambda x: x['edge'] < 10, 3)]:
    live.append(dict(key='e-' + name, dim='edge', bucket=name, order=order, **agg([x for x in LP if test(x)])))
for sp in SPORTS:
    xs = [x for x in LP if x['sp'] == sp]
    if xs: live.append(dict(key='s-' + sp, dim='sport', bucket=NAME[sp], order=0, **agg(xs)))
for mk, mn in [('ML', 'Moneyline'), ('SPR', 'Spread'), ('TOT', 'Total')]:
    live.append(dict(key='m-' + mk, dim='market', bucket=mn, order=0, **agg([x for x in LP if x['mk'] == mk])))
for r in live: r.update({k: None for k in ('clv_mean', 'clv_beat', 'gap_mean', 'move_mean', 'toward_pct')})
json.dump({'rows': live, 'meta': meta}, open(os.path.join(OUT, 'live.json'), 'w'))
# games where v7 logged both sides of one market: with both prices above the books' fair, one of them was stale
two = []
by = collections.defaultdict(list)
for x in P7: by[(x['sp'], x['game'], x['gday'], x['mk'])].append(x)
for (sp, game, gday, mk), xs in sorted(by.items(), key=lambda kv: kv[0][2] or ''):
    if len({x['side'] for x in xs}) < 2: continue
    a, b = xs[0], next(x for x in xs if x['side'] != xs[0]['side'])
    imp = 1 / dec(a['odds']) + 1 / dec(b['odds']); three = sp == 'Soccer' and mk == 'ML'
    fmt = lambda x: f"{x['side']} {'+' if x['odds'] > 0 else ''}{x['odds']} at {x['book']}"
    two.append({'key': f'{sp}-{gday}-{game}-{mk}', 'sport': NAME.get(sp, sp), 'day': gday, 'game': game, 'market': {'ML': 'Moneyline', 'SPR': 'Spread', 'TOT': 'Total'}.get(mk, mk),
                # a soccer moneyline is three-way (a draw too), so two sides adding to under 100% proves nothing there
                'first': fmt(a), 'second': fmt(b), 'combined': None if three else round(100 * imp, 1), 'sure_thing': (not three) and imp < 1, 'units': round(sum(x['u'] for x in xs if x['res']), 2)})
json.dump({'rows': two, 'meta': meta}, open(os.path.join(OUT, 'twosided.json'), 'w'))
# units by day: v7 practice (by the day each was logged) and live practice, with running totals
days = sorted({day_of(x['at']) for x in P7 + LP if x['res'] and x['at']})
cp = cl_ = 0; v7d = []
for d in days:
    pu = sum(x['u'] for x in P7 if x['res'] and day_of(x['at']) == d); lu = sum(x['u'] for x in LP if x['res'] and day_of(x['at']) == d)
    cp += pu; cl_ += lu
    v7d.append({'day': d, 'practice_units': round(pu, 2), 'live_units': round(lu, 2), 'practice_cum': round(cp, 2), 'live_cum': round(cl_, 2)})
json.dump({'rows': v7d, 'meta': meta}, open(os.path.join(OUT, 'v7daily.json'), 'w'))
print('edge', [(r['key'], r['graded'], r['units'], r['clv_mean']) for r in edge])
print('v7 rows', len(v7rows), sum(r['logged'] for r in v7rows))
print('ok')
