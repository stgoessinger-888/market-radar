from sweep import *
import gold
def ser7(k):
    d=gold.g if k=='GOLD' else gold.ser(k); full=pd.date_range(max(d.index[0],pd.Timestamp('2001-01-01')),'2026-12-22'); D7=d.reindex(full); c=D7.close.ffill(); o=D7.open.bfill(limit=5); return pd.DataFrame(dict(open=o.fillna(c),close=c))
def weekly(k,s=200):
    D=ser7(k); c=D.close; sm=c.rolling(s).mean(); so=D.index.weekday==6; up=(c>sm); x=D.open.shift(-1).fillna(c); r=pd.DataFrame(dict(c=c,x=x,en=(up&so),ex=(~up&so&sm.notna()))); return r.reindex(TC)
CB=None
def combo(sl,frm,to=None,pct=.005,risk=.01,cap=.25,maxpos=5,k=3.,s=200,detail=False,qmax=10,rule=B55,first=True):
    global CB
    key=(qmax,str(rule)); 
    if CB is None or CB[0]!=key: CB=(key,join([coinblk(qmax,rule)]))
    A,K=CB[1]; C,X,en,ex,V,S=A; W={n:(w,weekly(n,s)) for n,w in sl.items()}
    a=np.searchsorted(TC,pd.Timestamp(frm)); b=NC if to is None else np.searchsorted(TC,pd.Timestamp(to)); cash=1000.; pos={}; g={}; eq=np.zeros(b-a); log=[]; fees=0.
    wv={n:(w,d.c.to_numpy(),d.x.to_numpy(),d.en.to_numpy(bool),d.ex.to_numpy(bool)) for n,(w,d) in W.items()}
    for t in range(a,b):
        v=cash+sum(q['u']*wv[n][1][t] for n,q in g.items())
        for m,p in pos.items():
            if C[m,t]==C[m,t]: p['l']=C[m,t]
            v+=p['u']*p['l']
        eq[t-a]=v
        if t==b-1: break
        for m in list(pos):
            p=pos[m]; c=C[m,t]
            if c!=c: continue
            p['hi']=max(p['hi'],c); p['st']=max(p['st'],p['hi']-k*p['at'])
            if c<p['st'] or ex[m,t]:
                x=X[m,t] if X[m,t]==X[m,t] else c; val=p['u']*x; cash+=val*(1-pct); fees+=val*pct; log.append((K[m],p['i'],t,p['e'],x,val*(1-pct)-p['c'],v)); del pos[m]
        for n in list(g):
            if wv[n][4][t]: q=g.pop(n); val=q['u']*wv[n][2][t]; cash+=val*(1-pct); fees+=val*pct; log.append((n,q['i'],t,q['e'],wv[n][2][t],val*(1-pct)-q['c'],v))
        def slv():
            nonlocal cash,fees
            for n in wv:
                if n not in g and wv[n][3][t]:
                    val=min(v*wv[n][0],cash/(1+pct))
                    if val>5: x=wv[n][2][t]; g[n]=dict(u=val/x,i=t,e=x,c=val*(1+pct)); cash-=val*(1+pct); fees+=val*pct
        if first: slv()
        cd=[m for m in np.where(en[:,t]>0)[0] if m not in pos and X[m,t]==X[m,t] and V[m,t]>0]; cd.sort(key=lambda m:-S[m,t])
        for m in cd:
            if len(pos)>=maxpos: break
            x,at=X[m,t],V[m,t]; val=min(v*risk/(k*at)*x,v*cap,cash/(1+pct))
            if k*at>=x or val<5: continue
            cash-=val*(1+pct); fees+=val*pct; pos[m]=dict(u=val/x,at=at,st=x-k*at,hi=x,l=x,i=t,e=x,c=val*(1+pct))
        if not first: slv()
    y=(b-a)/365.25; pk=np.maximum.accumulate(eq); rr=eq[1:]/eq[:-1]-1; r=(((eq[-1]/1000)**(1/y)-1)*100,(1-eq/pk).max()*100,rr.mean()/rr.std()*365.25**.5,len(log)/y)
    return (r,eq,log,fees,TC[a:b]) if detail else r
PER=(('2019-01-01','2022-01-01'),('2022-01-01',None),('2019-01-01',None))
if __name__=='__main__':
    for nm,sl in (('nur Coins',{}),('Gold 25',{'GOLD':.25}),('SPY 25',{'SPY':.25}),('QQQ 25',{'QQQ':.25}),('Gold 25 + SPY 25',{'GOLD':.25,'SPY':.25}),('Gold 25 + QQQ 25',{'GOLD':.25,'QQQ':.25}),('Gold 20 + SPY 20',{'GOLD':.2,'SPY':.2}),('Gold 33 + SPY 33',{'GOLD':.33,'SPY':.33}),('Gold 25 + Silber 10',{'GOLD':.25,'SLV':.1}),('Gold 25 + DBC 15',{'GOLD':.25,'DBC':.15}),('Gold 25 + USO 10',{'GOLD':.25,'USO':.1})):
        print(f"{nm:22s}",f([combo(sl,*p) for p in PER]))
    print('\nLinie 150/250 Tage: '); 
    for s in (100,150,250,300): print(s,f([combo({'GOLD':.25},*p,s=s) for p in PER]))
    print('\nnur Baustein Gold 100 % ueber 200-Tage-Linie, woechentlich, 0,5 % Kosten, je Zeitraum (ohne Coins):')
    for n in ('GOLD','SPY','QQQ','SLV','DBC'):
        o=[]
        for fr,to in (('2007-06-01','2012-01-01'),('2012-01-01','2019-01-01'),('2019-01-01','2026-12-22')):
            D=ser7(n); c=D.close; sm=c.rolling(200).mean(); so=D.index.weekday==6; st=pd.Series(np.where(so,np.where(c>sm,1.,0.),np.nan),D.index).ffill().shift(1).fillna(0); r=c.pct_change().fillna(0); q=(st*r)[fr:to]; ch=st.diff().abs().fillna(0)[fr:to]; e=((1+q)*(1-ch*.005)).cumprod(); y=len(e)/365.25; h=c[fr:to]; o.append(f"{(e.iloc[-1]**(1/y)-1)*100:5.1f}%/J DD {(1-e/e.cummax()).max()*100:3.0f}% (halten {((h.iloc[-1]/h.iloc[0])**(1/y)-1)*100:5.1f}% DD {(1-h/h.cummax()).max()*100:3.0f}%)")
        print(f"{n:5s}",' | '.join(o))
