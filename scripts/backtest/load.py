import json, glob, collections
import os
REPO=os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
def games():
    out=[]
    for f in sorted(glob.glob(REPO+'/data/track/*/*.json')):
        out += list(json.load(open(f))['games'].values())
    return out
def dec(o): return 1+o/100 if o>0 else 1+100/-o
