# Gold und Silber: welche einfache Regel haelt ueber mehrere Zeitraeume? Voll investiert oder draussen, Kosten je Seite 0,1 / 0,5 %
from t1 import *
y=pd.read_csv('/tmp/bot/gh/nxbodyevzncvre__xaualgotrade/data/raw/XAUUSD_D1_yahoo.csv'); y.columns=[c.lower() for c in y.columns]; c0=y.columns[0]; y.index=pd.to_datetime(y[c0],utc=True).dt.tz_localize(None).dt.normalize()
def ser(k):
    j=ei[k]; ok=np.isfinite(et['C'][j]); return pd.DataFrame({q:et[z][j][ok] for q,z in (('open','O'),('high','H'),('low','L'),('close','C'))},index=et['T'][ok])
gl=ser('GLD'); old=y[y.index<gl.index[0]][['open','high','low','close']].astype(float); old=old*gl.close.iloc[0]/float(y.close.asof(gl.index[0])); g=pd.concat([old,gl])
sv=ser('SLV')
def test(d,frm,to,fee):
    G=dict(O=d.open.to_numpy()[None],H=d.high.to_numpy()[None],L=d.low.to_numpy()[None],C=d.close.to_numpy()[None],T=d.index); prep(G); T=G['T']; a=max(210,np.searchsorted(T,pd.Timestamp(frm))); b=np.searchsorted(T,pd.Timestamp(to)); R={}
    c=G['C'][0]; yrs=(T[b-1]-T[a]).days/365.25
    def rec(n,eq,nt): pk=np.maximum.accumulate(eq); R[n]=(((eq[-1]/eq[0])**(1/yrs)-1)*100,(1-eq/pk).max()*100,nt/yrs)
    rec('halten',c[a:b],0)
    for n in (50,100,150,200,250):
        # taeglich gegen die Linie
        en=G['C']>sma(G['C'],n); ex=~en; eq,tr,s=port(G['C'],G['X'],en,ex,G['V'],G['C'],a,b,k=0,cap=1,maxpos=1,pct=fee,mode=1,trail=0); rec(f'Linie {n}',eq,len(tr))
        # nur montags (woechentlich)
        wk=np.array([T[i].isocalendar()[1]!=T[min(i+1,len(T)-1)].isocalendar()[1] for i in range(len(T))]); eq,tr,s=port(G['C'],G['X'],en&wk[None],ex&wk[None],G['V'],G['C'],a,b,k=0,cap=1,maxpos=1,pct=fee,mode=1,trail=0); rec(f'Linie {n} woech.',eq,len(tr))
    for (n,m),k in (((20,10),3),((55,20),3),((55,20),0),((100,50),0),((100,50),5),((200,100),0)):
        en,ex=sig(G,'brk',(n,m),); eq,tr,s=port(G['C'],G['X'],en,ex,G['V'],G['C'],a,b,k=k,cap=1,maxpos=1,pct=fee,mode=1,trail=1); rec(f'Ausbruch {n}/{m} k{k}',eq,len(tr))
    return R
for nm,d,per in (('Gold',g,(('2002-01-01','2012-01-01'),('2012-01-01','2019-01-01'),('2019-01-01','2026-12-22'),('2002-01-01','2026-12-22'))),('Silber',sv,(('2007-06-01','2012-01-01'),('2012-01-01','2019-01-01'),('2019-01-01','2026-12-22'),('2007-06-01','2026-12-22')))):
    for fee in (.001,.005):
        RR=[test(d,a,b,fee) for a,b in per]; print(f'\n## {nm}, Kosten {fee*100:.1f} % je Seite:', ' | '.join(a[:4]+'-'+b[:4] for a,b in per))
        for k in RR[0]: print(f"{k:24s}",' | '.join(f"{r[k][0]:6.1f}%/J DD {r[k][1]:3.0f}% T {r[k][2]:4.1f}" for r in RR))
