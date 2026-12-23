import sys,json,numpy as np,pandas as pd,datetime as dt
sys.path.append('/tmp/research/alt'); import eng
ix=lambda d:(d-eng.D0).days
a=ix(dt.date(2019,1,1) if not isinstance(eng.D0,dt.datetime) else dt.datetime(2019,1,1)); N=eng.N
def ser(s):
    i=eng.K.index(s) if isinstance(eng.K,list) else list(eng.K).index(s); c=eng.C[i][a:].astype(float); return pd.Series(c).ffill().to_numpy()
P={s:ser(s) for s in ('BTC','ETH','SOL','XRP')}; T=N-a
bot={l:np.array(json.load(open(f'/tmp/ideas/bot_{l}.json')))/1000 for l in('low','mid','high')}
def rot(l):
    R=dict((int(k),v) for k,v in json.load(open(f'/tmp/ideas/rot_{l}.json'))); d0=(dt.date(2019,1,1)-dt.date(1970,1,1)).days; o=[];last=1
    for i in range(T): last=R.get(d0+i,last); o.append(last)
    return np.array(o)
R={l:rot(l) for l in('low','mid','high')}
n=min(T,len(bot['mid'])); r=lambda x:np.concatenate([[0],x[1:n]/x[:n-1]-1])
w={'BTC':.7,'ETH':.1,'SOL':.1,'XRP':.1}
def spot():
    v=np.ones(n); u=None; tot=1.0
    for i in range(n):
        if i: tot=sum(u[s]*P[s][i] for s in u)
        if i%91==0:
            ok=[s for s in w if np.isfinite(P[s][i]) and P[s][i]>0 and i+a>0 and (s=='BTC' or np.isfinite(P[s][max(0,i-30)]))]; q=sum(w[s] for s in ok); u={s:tot*w[s]/q/P[s][i] for s in ok}
        v[i]=tot
    return v
S=spot(); C=np.cumprod(np.full(n,1+.02/365.25))
def mix(ws,rl='mid',bl='mid',f=0,reb=91):
    X=[S,R[rl][:n],bot[bl][:n],C]; X=[x[f:]/x[f] for x in X]; m=len(X[0]); u=[q for q in ws]; e=np.ones(m); base=[1]*4; tot=1
    for i in range(m):
        if i: tot=sum(u[k]*X[k][i]/base[k] for k in range(4))
        if i and i%reb==0: u=[tot*q for q in ws]; base=[X[k][i] for k in range(4)]
        e[i]=tot
    return e
def st(e):
    y=len(e)/365.25; pk=np.maximum.accumulate(e); dd=1-e/pk; w12=e[365:]/e[:-365]-1
    return f"{(e[-1]**(1/y)-1)*100:5.1f} %/J  Rückgang {dd.max()*100:4.0f} %  schlechteste 12 Mon. {w12.min()*100:4.0f} %  x{e[-1]:.2f}"
f22=(dt.date(2022,1,1)-dt.date(2019,1,1)).days
print('Tage',n,'letzter',dt.date(2019,1,1)+dt.timedelta(n-1))
for nm,x in (('Spot halten',S),('Rotation mid',R['mid'][:n]),('Bot mid',bot['mid'][:n])): print(nm.ljust(34),st(x/x[0]),'| 2022:',st(x[f22:]/x[f22]))
for nm,ws,rl,bl in (('Vorsichtig S10 R35 T15 K/C40',(.10,.35,.15,.40),'low','low'),('Vorsichtig mid S10 R35 T15 C40',(.10,.35,.15,.40),'mid','mid'),('Ausgewogen S25 R35 T20 C20',(.25,.35,.20,.20),'mid','mid'),('Ausgewogen S30 R30 T20 C20',(.30,.30,.20,.20),'mid','mid'),('Mutig S50 R25 T15 C10',(.50,.25,.15,.10),'mid','mid'),('Mutig S45 R25 T20 C10',(.45,.25,.20,.10),'mid','mid'),('nur Spot 100',(1,0,0,0),'mid','mid')):
    print(nm.ljust(34),st(mix(ws,rl,bl)),'| 2022:',st(mix(ws,rl,bl,f22)))
json.dump({'S':S.tolist(),'n':n},open('/tmp/ideas/spot.json','w'))
print('--- Spot nur Bitcoin'); B=P['BTC'][:n]/P['BTC'][0]; S=B
print('Bitcoin halten'.ljust(34),st(S),'| 2022:',st(S[f22:]/S[f22]))
for nm,ws,rl,bl in (('Vorsichtig S10 R35 T15 C40',(.10,.35,.15,.40),'low','low'),('Vorsichtig mid',(.10,.35,.15,.40),'mid','mid'),('Ausgewogen S25 R35 T20 C20',(.25,.35,.20,.20),'mid','mid'),('Ausgewogen S25 R35 T15 C25',(.25,.35,.15,.25),'mid','mid'),('Mutig S45 R30 T15 C10',(.45,.30,.15,.10),'mid','mid')):
    for reb in (91,365,99999): print(nm.ljust(28),str(reb).ljust(6),st(mix(ws,rl,bl,0,reb)),'| 2022:',st(mix(ws,rl,bl,f22,reb)))
