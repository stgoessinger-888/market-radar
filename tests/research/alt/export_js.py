# Tagesschluesse und woechentliche Top-40-Listen fuer die Rueckrechnung mit den Funktionen der App
import sys, json; sys.path.insert(0,'.')
from sim import *
from themes import T
ever=set(); top={}
for i in range(di('2017-12-31'),N):
    if wd[i]!=6: continue
    r=uni(i,'cap',100); L=[int(m) for m in np.where(r<40)[0] if m!=BI]; top[day(i+1) if i+1<N else str(D0+dt.timedelta(i+1))]=[K[m] for m in L]; ever|=set(L)
out=dict(d0=str(D0),top=top,th={K[m]:T.get(K[m],K[m]) for m in ever},c={})
for m in sorted(ever):
    a,b=int(start[m]),int(end[m]); out['c'][K[m]]=[a,[float('%.6g'%x) for x in C[m,a:b+1]]]
out['btc']=[0,[float('%.6g'%x) if x==x else None for x in B]]; out['btc_pre']=[float('%.6g'%x) if x==x else None for x in btc[:600]]
json.dump(out,open('/tmp/research/alt/alt.json','w')); print(len(ever),len(top))
