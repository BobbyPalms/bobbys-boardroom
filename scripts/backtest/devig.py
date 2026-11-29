from load import *
import math
def prop(q): s=sum(q); return [x/s for x in q]
def power(q):
    lo,hi=0.5,3.0
    for _ in range(60):
        k=(lo+hi)/2; s=sum(x**k for x in q)
        if s>1: lo=k
        else: hi=k
    k=(lo+hi)/2; return [x**k for x in q]
def shin(q):
    s=sum(q); lo,hi=0.0,0.4
    def ps(z): return [ (math.sqrt(z*z+4*(1-z)*x*x/s)-z)/(2*(1-z)) for x in q]
    for _ in range(60):
        z=(lo+hi)/2
        if sum(ps(z))>1: lo=z
        else: hi=z
    return ps((lo+hi)/2)
