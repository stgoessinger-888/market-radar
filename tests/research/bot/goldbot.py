from sweep import *
from gold import g
full=pd.date_range('2016-01-01','2026-12-22'); G7=g.reindex(full); c=G7.close.ffill(); G7=pd.DataFrame(dict(open=G7.open.fillna(c.shift(1)),high=G7.high.fillna(c),low=G7.low.fillna(c),close=c)).dropna()
def gblk(kind,n=55,m=20,s=200,k=3.):
    G=dict(O=G7.open.to_numpy()[None],H=G7.high.to_numpy()[None],L=G7.low.to_numpy()[None],C=G7.close.to_numpy()[None],T=G7.index); prep(G); C=G['C']; sm=sma(C,s); V=G['V'].copy()
    with np.errstate(all='ignore'):
        if kind=='brk': en=(C>shift(roll(C,n,'max')))&(C>sm); ex=C<shift(roll(C,m,'min'))
        else: so=(G['T'].weekday==6)[None,:]; en=(C>sm)&so; ex=(C<sm)&so; V=C*.01  # winzige "Schwankung": Groesse = Deckel 25 %, Stop ueber k*V egal -> eigener Block ohne Stop unten
    return [to_cal(G,C),to_cal(G,G['X']),to_cal(G,en.astype(np.uint8)),to_cal(G,ex.astype(np.uint8)),to_cal(G,V),to_cal(G,C/sm+ (5 if kind!='brk' else 0))],['GOLD']
# Gold als eigener Baustein: fester Anteil w, solange ueber der Linie (woechentlich); Coins bekommen den Rest. Einfache Naeherung: getrennte Konten, monatlich nicht ausgeglichen
W=dict(risk=.01,cap=.25,maxpos=5)
print('A nur Coins          ',f(two([coinblk(10,B55)],**W)))
print('B + Gold Ausbruch    ',f(two([coinblk(10,B55),gblk('brk')],**W)))
print('B + Gold 80/40 k5    ',f(two([coinblk(10,B55),gblk('brk',80,40)],**W)))
print('B + Gold GLD-Tage    ',f(two([coinblk(10,B55),etfblk(['GLD'],B55)],**W)))
# C: Gold ueber Linie. Eigene Simulation: Gold-Anteil w vom Gesamtkonto bei Einstieg, sonst wie Bot
def combo(w,s,frm,to=None,pct=.005,risk=.01,cap=.25,maxpos=5,k=3.):
    A,K=join([coinblk(10,B55)]); C,X,en,ex,V,S=A; gb=gblk('lin',s=s)[0]; gc,gx,ge,gex=gb[0][0],gb[1][0],gb[2][0],gb[3][0]
    a=np.searchsorted(TC,pd.Timestamp(frm)); b=NC if to is None else np.searchsorted(TC,pd.Timestamp(to)); cash=1000.; pos={}; gq=0.; eq=np.zeros(b-a); lastg=np.nan; nt=0
    for t in range(a,b):
        if gc[t]==gc[t]: lastg=gc[t]
        v=cash+gq*lastg if gq else cash
        for m,p in pos.items():
            if C[m,t]==C[m,t]: p['l']=C[m,t]
            v+=p['u']*p['l']
        eq[t-a]=v
        if t==b-1: break
        for m in list(pos):
            p=pos[m]; c=C[m,t]
            if c!=c: continue
            p['hi']=max(p['hi'],c); p['st']=max(p['st'],p['hi']-k*p['at'])
            if c<p['st'] or ex[m,t]: x=X[m,t] if X[m,t]==X[m,t] else c; cash+=p['u']*x*(1-pct); del pos[m]; nt+=1
        if gq and gex[t]: cash+=gq*gx[t]*(1-pct); gq=0.; nt+=1
        if not gq and ge[t] and w: val=min(v*w,cash/(1+pct)); 
        if not gq and ge[t] and w and val>5: gq=val/gx[t]; cash-=val*(1+pct)
        cd=[m for m in np.where(en[:,t]>0)[0] if m not in pos and X[m,t]==X[m,t] and V[m,t]>0]; cd.sort(key=lambda m:-S[m,t])
        for m in cd:
            if len(pos)>=maxpos: break
            x,at=X[m,t],V[m,t]; val=min(v*risk/(k*at)*x,v*cap,cash/(1+pct))
            if k*at>=x or val<5: continue
            cash-=val*(1+pct); pos[m]=dict(u=val/x,at=at,st=x-k*at,hi=x,l=x)
    y=(b-a)/365.25; pk=np.maximum.accumulate(eq); rr=eq[1:]/eq[:-1]-1; return (((eq[-1]/1000)**(1/y)-1)*100,(1-eq/pk).max()*100,rr.mean()/rr.std()*365.25**.5,nt/y)
for w in (0,.25,.4):
    for s in (200,280): print(f'C Gold-Anteil {w} ueber {s}-Tage-Linie, woechentlich',f([combo(w,s,*p) for p in (('2019-01-01','2022-01-01'),('2022-01-01',None),('2019-01-01',None))]))
