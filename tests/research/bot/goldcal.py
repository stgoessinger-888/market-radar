# Gold auf 7-Tage-Kalender (wie der Token PAXG): gleiche Regel in Kalendertagen? Allein und im Bot
from sweep import *
import pickle
d=pickle.load(open('/tmp/research/alt/px.pkl','rb')); j=d['K'].index('PAXG'); pax={q:d[q][j] for q in 'OHLC'}; ok=np.isfinite(pax['C']); print('PAXG',TC[np.where(ok)[0][0]].date(),TC[np.where(ok)[0][-1]].date(),ok.sum())
gg=to_cal(et,np.vstack([et[q][ei['GLD']] for q in 'OHLC'])); 
from gold import g
full=pd.date_range('2001-01-01','2026-12-21'); G7=g.reindex(full); c=G7.close.ffill(); G7=pd.DataFrame(dict(open=G7.open.fillna(c),high=G7.high.fillna(c),low=G7.low.fillna(c),close=c)).dropna()
def bt(D,frm,n,m,k,s,fee,to=None,cap=.98,mode=1,risk=.01):
    G=dict(O=D.open.to_numpy()[None],H=D.high.to_numpy()[None],L=D.low.to_numpy()[None],C=D.close.to_numpy()[None],T=D.index); prep(G); C=G['C']; T=G['T']; sm=sma(C,s)
    with np.errstate(all='ignore'): en=(C>shift(roll(C,n,'max')))&(C>sm); ex=C<shift(roll(C,m,'min'))
    a=max(np.searchsorted(T,pd.Timestamp(frm)),s+5); b=len(T) if to is None else np.searchsorted(T,pd.Timestamp(to)); eq,tr,_=port(C,G['X'],en,ex,G['V'],C,a,b,k=k,cap=cap,maxpos=1,pct=fee,mode=mode,risk=risk,trail=1); y=(T[b-1]-T[a]).days/365.25; pk=np.maximum.accumulate(eq); return f"{((eq[-1]/eq[0])**(1/y)-1)*100:5.1f}%/J DD {(1-eq/pk).max()*100:3.0f}% T {len(tr)/y:3.1f} Ø {(tr.x/tr.e-1).mean()*100 if len(tr) else 0:5.2f}%"
P7=pd.DataFrame(dict(open=pax['O'][ok],high=pax['H'][ok],low=pax['L'][ok],close=pax['C'][ok]),index=TC[ok])
print('voll investiert, 0,5 % Kosten: GLD-Kalender 2002-2012 | 2012-2019 | 2019-2026 | PAXG 2021-2026')
for n,m,k,s in ((55,20,3,200),(77,28,3,280),(77,28,4,280),(100,40,4,200),(100,50,5,200),(140,70,5,280),(55,20,5,200),(80,40,5,200)):
    print(n,m,k,s,'|',bt(G7,'2002-01-01',n,m,k,s,.005,'2012-01-01'),'|',bt(G7,'2012-01-01',n,m,k,s,.005,'2019-01-01'),'|',bt(G7,'2019-01-01',n,m,k,s,.005),'|',bt(P7,'2021-04-01',n,m,k,s,.005))
