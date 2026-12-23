from uni import *
import itertools, sys
P=dict(risk=.02,cap=.33,maxpos=5)
def two(bl,**kw):
    r=[]
    for frm,to in (('2019-01-01','2022-01-01'),('2022-01-01',None),('2019-01-01',None)):
        eq,tr,s,T=go(bl,frm,to,**kw); y=(T[-1]-T[0]).days/365.25; pk=np.maximum.accumulate(eq); rr=eq[1:]/eq[:-1]-1; r.append((((eq[-1]/eq[0])**(1/y)-1)*100,(1-eq/pk).max()*100,rr.mean()/rr.std()*365.25**.5,len(tr)/y))
    return r
f=lambda r:' | '.join(f"{a:6.1f}%/J DD {b:3.0f}% Sh {c:4.2f} T {d:4.0f}" for a,b,c,d in r)
if __name__=='__main__':
    print('Spalten: 2019-2021 | 2022-2026 | gesamt. Coins 1-10 + Gold, 2 % Risiko, max 33 %, 5 Plaetze, 0,5 % je Seite')
    print('\n# Ausbruch n/m, Stop k')
    for n,m in ((20,10),(30,15),(40,20),(55,20),(55,30),(70,35),(100,50)):
        for k in (2.,3.,4.,6.):
            r=('brk',(n,m),k); print(n,m,k,f(two([coinblk(10,r),etfblk(['GLD'],r)],k=k,**P)))
    bl=[coinblk(10,B55),etfblk(['GLD'],B55)]
    print('\n# Groesse')
    for rk,cp,mp in ((.005,.25,5),(.01,.25,5),(.015,.25,5),(.02,.25,5),(.02,.33,5),(.02,.5,5),(.03,.33,5),(.03,.5,5),(.02,.33,3),(.02,.33,4),(.02,.33,7),(.02,.33,10),(.04,.5,5)):
        print(rk,cp,mp,f(two(bl,risk=rk,cap=cp,maxpos=mp)))
    print('\n# Gebuehr je Seite')
    for c in (0,.001,.0025,.004,.005,.008,.01,.015,.02): print(c,f(two(bl,pct=c,**P)))
    print('\n# Anzahl Coins')
    for q in (3,5,7,10,12,15,20,30,40): print(q,f(two([coinblk(q,B55),etfblk(['GLD'],B55)],**P)))
