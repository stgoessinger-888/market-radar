# Flash-Crash-Tests mit Bitcoin-Minutenkursen (Bitstamp, github.com/ff137/bitstamp-btcusd-minute-data)
# Vorbereiten, in diesem Ordner:
#   gcc -O2 -o mk mk.c && (zcat HISTORISCH.csv.gz; cat UPDATE.csv) | ./mk > ../data/btc.bin
# Dann: python3 react.py (Kaufkurse, Reaktionszeit, Risiko), python3 pre.py (Vorwarnung), python3 lim.py und al.py (andere Schwellen)
import os, numpy as np, pandas as pd
b=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','data','btc.bin'),'rb'); N=int(np.frombuffer(b.read(8),np.int64)[0]); T=np.frombuffer(b.read(4*N),np.int32).astype(np.int64); O,H,L,C,V=[np.frombuffer(b.read(4*N),np.float32).astype(np.float64) for _ in range(5)]
def roll(x,W): return pd.Series(x).rolling(W+1,min_periods=1).max().values
def rollmin(x,W): return pd.Series(x).rolling(W+1,min_periods=1).min().values
D0=T[0]//86400; day=T//86400-D0
# Tageswerte: Hoch, Tief, Schluss und übliche Tagesspanne S (wie in der App), jeweils bekannt zu Tagesbeginn
g=pd.DataFrame({'d':day,'h':H,'l':L,'c':C}).groupby('d').agg(h=('h','max'),l=('l','min'),c=('c','last'))
pc=g.c.shift(1); tr=(np.maximum(g.h,pc)-np.minimum(g.l,pc))/pc
S=(0.15*tr+0.35*tr.rolling(5).mean()+0.3*tr.rolling(22).mean()+0.2*tr.rolling(90).mean()).shift(1)
sma200=g.c.rolling(200).mean().shift(1); Sd=S.reindex(range(int(day[-1])+1)).ffill().values; M200=sma200.reindex(range(int(day[-1])+1)).ffill().values
yr=pd.to_datetime(T,unit='s').year.values
def events(drop,th,cd,y0=2017):
    idx=np.where((drop<=-th)&(V>0)&(yr>=y0))[0]; out=[]; last=-10**12
    for i in idx:
        if i-last>cd: out.append(i); last=i
    return np.array(out,dtype=np.int64)
def fwd(e,h):
    j=e+h; ok=j<N; r=np.full(len(e),np.nan); r[ok]=C[j[ok]]/C[e[ok]]-1; return r
def st(r): r=r[~np.isnan(r)]; return f"{np.median(r)*100:+.1f}% ({(r>0).mean()*100:.0f}%, n={len(r)})" if len(r) else '-'
