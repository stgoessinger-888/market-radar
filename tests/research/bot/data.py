# Alle Maerkte auf ein einheitliches Format: dict(K, T(datetime64), O,H,L,C) mit M x N
import numpy as np, pandas as pd, pickle, glob, os, datetime as dt
B='/tmp/bot/gh/alm0421__alm0421/data/prices/'
def etf(names):
    F={}
    for s in names:
        d=pd.read_csv(B+s+'.csv',parse_dates=['date']).set_index('date'); f=d.adj_close/d.close; F[s]=pd.DataFrame(dict(O=d.open*f,H=d.high*f,L=d.low*f,C=d.adj_close,rc=d.close)); F[s]=F[s][~F[s].index.duplicated(keep='last')]
    T=pd.DatetimeIndex(sorted(set().union(*[x.index for x in F.values()])))
    return dict(K=list(names),T=T,**{c:np.array([F[s][c].reindex(T).to_numpy(float) for s in names]) for c in 'OHLC'})
def coins():
    import sys; sys.path.append('/tmp/research/alt'); import eng
    T=pd.DatetimeIndex([eng.D0+dt.timedelta(i) for i in range(eng.N)]); return dict(K=eng.K,T=T,O=eng.O,H=eng.H,L=eng.L,C=eng.C,CAP=eng.CAP,V30=eng.V30,age=eng.age,btc=eng.B,ix=eng.ix)
def sp500():
    L=[pd.read_parquet(f) for f in sorted(glob.glob('/home/claude/pong0401/dual-momentum-dashboard/data/prices/*.parquet'))]
    D=pd.concat(L).sort_index(); D.index=pd.to_datetime(D.index).tz_localize(None).normalize(); D=D[~D.index.duplicated(keep='last')]; D=D[D.index.isin(D['SPY'].dropna().index)]
    m=pd.read_csv('/home/claude/pong0401/dual-momentum-dashboard/vendor/data/cache/pit_sp500_membership_intervals.csv',parse_dates=['start_date','end_date'])
    K=[k for k in D.columns if k in set(m.ticker)]; C=D[K].to_numpy(float).T; mem=np.zeros(C.shape,bool); T=D.index; ix={k:j for j,k in enumerate(K)}
    for _,r in m.iterrows():
        if r.ticker in ix: mem[ix[r.ticker],(T>=r.start_date)&(T<=(r.end_date if pd.notna(r.end_date) else T[-1]))]=True
    return dict(K=K,T=T,C=C,mem=mem,spy=D['SPY'].to_numpy(float),all=D)
if __name__=='__main__':
    E=etf(['GLD','SLV','PPLT','PALL','CPER','USO','BNO','UNG','UGA','DBA','CORN','WEAT','SOYB','CANE','DBB','DBC','SPY','QQQ','IWM','SMH','FEZ','EWG','GDX','TLT','BIL'])
    for j,k in enumerate(E['K']):
        c=pd.Series(E['C'][j],E['T']).dropna(); r=c.pct_change().dropna(); s=c['2019':]
        print(f"{k:5s} {c.index[0].date()}-{c.index[-1].date()} n={len(c)} max Tag {r.max()*100:6.1f}% min {r.min()*100:6.1f}% | seit 2019 {(s.iloc[-1]/s.iloc[0])**(365.25/(s.index[-1]-s.index[0]).days)*100-100:6.1f}%/J maxDD {((s/s.cummax())-1).min()*100:5.0f}% | 2026 {(c.iloc[-1]/c[:'2025'].iloc[-1]-1)*100:6.1f}% vom Hoch {(c.iloc[-1]/c.max()-1)*100:5.0f}% ueber 200T {c.iloc[-1]>c.iloc[-200:].mean()}")
    S=sp500(); print('S&P-Werte',S['C'].shape,'Mitglieder heute',S['mem'][:,-1].sum(),'mit Kurs',(S['mem'][:,-1]&np.isfinite(S['C'][:,-1])).sum(), S['T'][0].date(),S['T'][-1].date())
    for y in (1998,2005,2012,2019,2024): i=np.searchsorted(S['T'],pd.Timestamp(f'{y}-06-15')); print(y,'Mitglieder',S['mem'][:,i].sum(),'mit Kurs',(S['mem'][:,i]&np.isfinite(S['C'][:,i])).sum())
