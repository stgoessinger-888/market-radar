# Daten fuer den Test mit den Funktionen der App: Coins, die je unter den 10 groessten waren, dazu Gold und S&P 500 auf 7-Tage-Kalender
from sleeves import *
import json
i0=np.searchsorted(TC,pd.Timestamp('2018-12-01')); r=co['rank']; use=np.where((r[:,i0:]<10).any(1))[0]; use=sorted(set(use)|{co['ix']['BTC']}); d0=int((TC[0]-pd.Timestamp('1970-01-01')).days)
g=lambda v:None if not np.isfinite(v) else float('%.7g'%v)
out=dict(d0=d0,n=NC,coins={})
for j in use:
    f=np.where(np.isfinite(co['C'][j]))[0]; a,b=f[0],f[-1]
    out['coins'][co['K'][j]]=dict(a=int(a),k=[[g(co[q][j,t]) for q in 'OHLC'] for t in range(a,b+1)],ok=''.join('1' if x else '0' for x in (r[j,a:b+1]<10)))
import csv,datetime as dt
# BTC vor August 2017 fuer die 200-Tage-Linie
out['btcAll']=[g(x) for x in eng.btc]  # ab 600 Tage vor TC[0], lueckenlos
for n,k in (('GOLD','GOLD'),('SPY','SPY')):
    D=ser7(k).reindex(pd.date_range('2016-06-01','2026-12-22')).ffill(); out[n]=dict(d0=int((D.index[0]-pd.Timestamp('1970-01-01')).days),k=[[g(o),g(c)] for o,c in zip(D.open,D.close)])
json.dump(out,open('/tmp/bot/out/bot.json','w')); print(len(use),[co['K'][j] for j in use])
