from sweep import *
bl=[coinblk(10,B55),etfblk(['GLD'],B55)]
print('Kleine Betraege: Coins 1-10 + Gold, 55/20, 2019-2026')
for lab,kw in (('1 % Risiko',dict(risk=.01,cap=.25,maxpos=5)),('2 % Risiko',P)):
    for start in (100,250,500,1000,5000):
        r=[]
        for nm,pct,fix in (('0,1 %',.001,0),('0,4 %',.004,0),('0,8 %',.008,0),('1 EUR fix',.0005,1.)):
            eq,tr,s,T=go(bl,'2019-01-01',None,pct=pct,fix=fix,start=start,minord=5.,**kw); y=(T[-1]-T[0]).days/365.25; pk=np.maximum.accumulate(eq); r.append(f"{nm}: x{eq[-1]/start:5.2f} DD {(1-eq/pk).max()*100:3.0f}% Geb. {s['fees']/start*100:4.0f}% skip {int(s['skip'])}")
        print(lab,f"{start:5d} $",' | '.join(r))
eq,tr,s,T=go(bl,'2019-01-01',None,risk=.01,cap=.25,maxpos=5,start=1000); v=tr.cost/pd.Series([eq[int(i)-int(np.searchsorted(TC,T[0]))] for i in tr.i]); print('Groesse je Trade in % vom Konto: Median %.0f, 10 %%-Wert %.0f, 90 %%-Wert %.0f'%(v.median()*100,v.quantile(.1)*100,v.quantile(.9)*100))
g=(tr.ret+1)*1.005/.995*1.005 # ungefaehr brutto
br=tr.x/tr.e-1; print('Brutto je Trade: Schnitt %.1f %%, Median %.1f %%; Coins %.1f %%, Gold %.1f %%'%(br.mean()*100,br.median()*100,br[tr.K!='GLD'].mean()*100,br[tr.K=='GLD'].mean()*100))
# Ausfuehrung spaeter: 6 Stunden nach Tagesschluss (7 Uhr Wien) mit 15-Min.-Daten der 6 Coins
import t3
D={}
for q in ('BTC','ETH','BNB','XRP','LTC','TRX'):
    d=t3.rd(t3.Y+q+'USDT_15m.csv'); o=d.open; D[q]=(o[o.index.hour*60+o.index.minute==0],o[(o.index.hour==6)&(o.index.minute==0)])
z=tr[tr.K.isin(D)&(tr.T1<'2026-01-08')]; a=[];b=[]
for _,r in z.iterrows():
    o0,o6=D[r.K]
    t0=r.T0+pd.Timedelta(days=1); t1=r.T1+pd.Timedelta(days=1)
    try: a.append(o6[t0+pd.Timedelta(hours=6)]/o0[t0]-1); b.append(o6[t1+pd.Timedelta(hours=6)]/o0[t1]-1)
    except KeyError: pass
a=np.array(a);b=np.array(b); print(f'7 Uhr statt 1 Uhr: Kauf im Schnitt {a.mean()*100:+.2f} % teurer (Median {np.median(a)*100:+.2f}, n={len(a)}), Verkauf {b.mean()*100:+.2f} % (Median {np.median(b)*100:+.2f}, n={len(b)})')
