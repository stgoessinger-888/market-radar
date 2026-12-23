from t1 import *
def yr(eq,T): 
    s=pd.Series(eq,T); y=s.groupby(s.index.year).last(); f=pd.concat([pd.Series([s.iloc[0]],[s.index[0].year-1]),y]); return (f.pct_change().dropna()*100).round(0).astype(int).to_dict()
def runp(g,fam,p,kk,frm,slots,cap,pct,fix=0.,mode=1,start=1000.,score='str',maxhold=0,risk=.01,to=None,minord=5.):
    k,mask=GR[g] if isinstance(g,str) else g; G=R[k]; T=G['T']; a=np.searchsorted(T,pd.Timestamp(frm)); b=len(T) if to is None else np.searchsorted(T,pd.Timestamp(to))
    en,ex=sig(G,fam,p); en=en&mask
    with np.errstate(all='ignore'): S=G['C']/G['s200']
    eq,tr,s=port(G['C'],G['X'],en,ex,G['V'],S,a,b,start=start,risk=risk,k=kk,cap=cap,maxpos=slots,pct=pct,fix=fix,minord=minord,trail=1,maxhold=maxhold,mode=mode)
    return eq,tr,s,T[a:b]
def fmt(eq,tr,s,T):
    y=(T[-1]-T[0]).days/365.25; pk=np.maximum.accumulate(eq); per=len(eq)/y; r=eq[1:]/eq[:-1]-1
    return f"1000 -> {eq[-1]:6.0f} | {((eq[-1]/eq[0])**(1/y)-1)*100:5.1f}%/J  DD {(1-eq/pk).max()*100:3.0f}%  Sharpe {r.mean()/r.std()*np.sqrt(per):4.2f}  Trades/J {len(tr)/y:5.1f} Treffer {(tr.ret>0).mean()*100 if len(tr) else 0:3.0f}%  Gebuehren {s['fees']:6.0f}  investiert {s['inv']*100:3.0f}%"
SET=[('Coins 1-10',5,.2,.005,0),('Coins 11-40',5,.2,.006,0),('Coins 41-150',5,.2,.009,0),('US-Einzelaktien',5,.2,.0005,1.),('Aktien-Index (SPY,QQQ,IWM,FEZ,EWG)',5,.2,.0005,1.),('Gold',1,.98,.0005,1.),('Silber',1,.98,.0005,1.),('Platin/Palladium/Kupfer',3,.33,.0005,1.),('Oel/Gas',4,.25,.0005,1.),('Agrar',5,.2,.0005,1.)]
if __name__=='__main__':
    for frm in ('2019-01-01','2022-01-01'):
        print('\n#### ab',frm)
        for g,sl,cap,pct,fix in SET:
            print('\n##',g)
            for fam,p,kk in FAM[:9]:
                mh=0 if fam in('brk','ma','mom') else 10
                eq,tr,s,T=runp(g,fam,p,kk,frm,sl,cap,pct,fix,maxhold=mh); print(f"{NM[fam]+' '+str(p):22s}",fmt(eq,tr,s,T))
