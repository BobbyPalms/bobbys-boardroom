# Builds the data files for the "Algorithm performance since Nov 30" dashboard from the Boardroom's graded log
# (data/track) and data/learned.json. Run from the repo root:  python3 scripts/perf_dashboard.py [out_dir]
# Writes sports.json, daily.json and v7.json ({rows, meta}). Periods: "before" = Nov 3-29 2026 (fixed), "since" =
# Nov 30 2026 through today (Eastern). The daily scheduled task uploads the three files to the dashboard.
# Units are flat 1u per play at the logged price. Soccer moneylines are graded three-way (a draw loses).
import json, glob, math, collections, os, sys, datetime, subprocess
REPO = os.getcwd()
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(REPO, 'dist-dashboard')
os.makedirs(OUT, exist_ok=True)
TODAY = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=5)).strftime('%Y-%m-%d')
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
V7S = ['Soccer', 'CBB', 'CBBW', 'NBA', 'NHL', 'NFL', 'CFB']
v7rows = []
for sp in V7S:
    for mk, mname in [('ML', 'Moneyline'), ('SPR', 'Spread'), ('TOT', 'Total')]:
        es = [(g, e) for g in G.values() if g.get('sport') == sp for e in g.get('entries', []) if e.get('v') == 7 and e.get('market') == mk]
        gr = [(g, e) for g, e in es if g.get('result') and e.get('res')]
        cl = [e['clv'] for g, e in gr if isinstance(e.get('clv'), (int, float))]
        c7 = ((L.get(sp) or {}).get('clv7') or {}).get(mk) or {}
        n7, m7 = c7.get('n', 0) or 0, c7.get('mean')
        v7rows.append({'sport': NAME[sp], 'key': f'{sp}-{mk}', 'market': mname, 'logged': len(es), 'practice': sum(1 for _, e in es if e.get('practice')),
            'graded': len(gr), 'units': round(sum(e.get('u') or 0 for _, e in gr), 2), 'clv_n': len(cl), 'clv_mean': round(100 * sum(cl) / len(cl), 2) if cl else None,
            'clv_beat': round(100 * sum(1 for x in cl if x > 0) / len(cl)) if cl else None, 'proof_n': n7, 'proof_needed': 50,
            'status': 'Official' if n7 >= 50 and (m7 or 0) >= 0 else 'Practice'})
json.dump({'rows': v7rows, 'meta': meta}, open(os.path.join(OUT, 'v7.json'), 'w'))
print('v7 rows', len(v7rows), sum(r['logged'] for r in v7rows))
print('ok')
