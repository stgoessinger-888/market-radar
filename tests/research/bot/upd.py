# Wie oft muss die Liste der groessten Coins erneuert werden? Und: Rang nur nach Marktwert
from sweep import *
import eng
r0=co['rank']; W=dict(risk=.01,cap=.25,maxpos=5)
g=etfblk(['GLD'],B55)
print('Liste alle x Tage erneuert (Rang nach Marktwert und Umsatz):')
for st in (7,30,90,180,365):
    res=[]
    for off in ((0,) if st==7 else (0,st//3,2*st//3)):
        r=r0.copy()
        for i in range(NC): j=max(0,((i-off)//st)*st+off); r[:,i]=r0[:,j]
        co['rank']=r; res.append(two([coinblk(10,B55),g],**W))
    print(st,' || '.join(f(x) for x in res)[:330])
co['rank']=r0
cr=np.argsort(np.argsort(-np.nan_to_num(np.where((co['age']>=100)&np.isfinite(co['C']),co['CAP'],np.nan),nan=-1),axis=0),axis=0); cr=np.hstack([np.full((cr.shape[0],1),999),cr[:,:-1]])
co['rank']=cr; print('nur Marktwert ',f(two([coinblk(10,B55),g],**W)))
vr=np.argsort(np.argsort(-np.nan_to_num(np.where((co['age']>=100)&np.isfinite(co['C']),co['V30'],np.nan),nan=-1),axis=0),axis=0); vr=np.hstack([np.full((vr.shape[0],1),999),vr[:,:-1]])
co['rank']=vr; print('nur Umsatz    ',f(two([coinblk(10,B55),g],**W)))
co['rank']=r0
PRIV=['ZEC','XMR','DASH','SCRT','ROSE']; m=np.isin([k.split('~')[0] for k in co['K']],PRIV); r=r0.copy(); r[m]=10**6; co['rank']=r; print('ohne anonyme Coins',f(two([coinblk(10,B55),g],**W)))
# heutige App-Liste rueckwirkend (geschoent)
APP=['BTC','ETH','XRP','BNB','SOL','TRX','ADA','BCH','LINK','XLM','LTC','AVAX','SUI','HBAR','TON','DOT','UNI','AAVE','NEAR','ETC']; r=np.full_like(r0,10**6); 
for k in APP:
    for j,n in enumerate(co['K']):
        if n.split('~')[0]==k: r[j]=5
co['rank']=r; print('App-Liste heute (20 feste Coins, geschoent), 0,5 %',f(two([coinblk(10,B55),g],**W))); print('  dieselbe mit 0,2 % Kosten',f(two([coinblk(10,B55),g],pct=.002,**W)))
co['rank']=r0; i=np.searchsorted(TC,pd.Timestamp('2026-10-05')); print('Top 20 am 5.10.2026:',[co['K'][x] for x in np.argsort(r0[:,i])[:20]]); print('nach Marktwert:',[co['K'][x] for x in np.argsort(cr[:,i])[:24]])
