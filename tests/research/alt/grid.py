from sim import *
import itertools, sys, pickle
F='2018-09-01'; res=[]
for reg,L,W,rel,k,n,mode in itertools.product(('100','200'),(50,100),(14,30,60,90,180),(True,),(1,3,5,8),(15,25,40,80),('both','cap','vol')):
    o=run(F,reg=reg,L=L,W=W,rel=rel,k=k,n=n,mode=mode); s=st(o['eq']); res.append((reg,L,W,rel,k,n,mode,s[0],s[1],s[2],years(o['eq'],o['a']),o['inv']))
pickle.dump(res,open('/tmp/research/alt/grid.pkl','wb')); print(len(res))
import collections
def agg(ix,name):
    g=collections.defaultdict(list)
    for r in res: g[r[ix]].append((r[7],r[8]))
    print(name,{k:(round(float(np.median([a for a,_ in v]))),round(float(np.median([b for _,b in v])))) for k,v in g.items()})
for i,n in enumerate(('reg','L','W','rel','k','n','mode')): agg(i,n)
res.sort(key=lambda r:-r[7]); 
for r in res[:8]+res[-4:]: print(r)
c=np.array([r[7] for r in res]); print('Median p.a.',np.median(c),'Anteil besser als BTC-Regime 28 %:',np.mean(c>28))
