import json, csv, glob, os, pickle, datetime as dt, re
import numpy as np
D0=dt.date(2017,8,1); D1=dt.date(2026,12,22); N=(D1-D0).days+1
base='/tmp/dl/gh/'
O={};H={};L={};C={};Q={};S={}
def put(sym,d,o,h,l,c,q,src):
    if d<0 or d>=N or not c>0: return
    if sym not in C:
        for X in (O,H,L,C,Q): X[sym]=np.full(N,np.nan)
        S[sym]=np.zeros(N,np.int8)
    if C[sym][d]==C[sym][d]: return
    O[sym][d]=o;H[sym][d]=h;L[sym][d]=l;C[sym][d]=c;Q[sym][d]=q;S[sym][d]=src
ms=lambda t:(dt.datetime.fromtimestamp(t/1000,dt.timezone.utc).date()-D0).days
n=0
for f in glob.glob(base+'yiningirisli__lastproject/data/raw/binance_klines_1d_2026-07-29/*USDT.json'):
    sym=os.path.basename(f)[:-9]
    j=json.load(open(f)); rows=j.get('klines') or j.get('data') or j.get('rows') or next(v for v in j.values() if isinstance(v,list))
    for r in rows: put(sym,ms(r[0]),float(r[1]),float(r[2]),float(r[3]),float(r[4]),float(r[7]),1)
    n+=1
print('lastproject',n)
n=0
for f in glob.glob(base+'telaaron__DiamondHamster/research/quant-edge/runde-3-aufmerksamkeit/daten/universe_1d/*USDT.csv'):
    sym=os.path.basename(f)[:-8]
    for r in csv.reader(open(f)):
        if r[0]=='ts': continue
        put(sym,ms(int(r[0])),*(float(x) for x in r[1:5]),float(r[6]),2)
    n+=1
print('telaaron',n)
n=0
for f in glob.glob(base+'alanhwu__banjo-crypto/Binance Spot Data Through 09.03.23, 1D/usdt-pairs/*USDT.csv'):
    sym=os.path.basename(f)[:-8]
    for r in csv.reader(open(f)):
        try: t=dt.datetime.fromisoformat(r[0])+dt.timedelta(hours=8)
        except Exception: continue
        c=float(r[4]); put(sym,(t.date()-D0).days,*(float(x) for x in r[1:5]),float(r[5])*c,3)
    n+=1
print('banjo',n)
n=0
for f in glob.glob(base+'zzonge0730__CSE304_Project/data/binance_ohlcv/*USDT.csv'):
    sym=os.path.basename(f)[:-8]
    for r in csv.reader(open(f)):
        if r[0]=='date': continue
        d=(dt.date.fromisoformat(r[0][:10])-D0).days; c=float(r[4]); put(sym,d,*(float(x) for x in r[1:5]),float(r[5])*c,4)
    n+=1
print('zzonge',n)
n=0
for f in glob.glob(base+'HuaLiuLiuHuaHua__quantitative_framework/data/*USDT_1d_*.csv'):
    sym=os.path.basename(f).split('USDT_1d')[0]
    if sym.startswith('1000'): continue
    for r in csv.reader(open(f)):
        if r[0]=='timestamp': continue
        d=(dt.date.fromisoformat(r[0][:10])-D0).days; c=float(r[4])
        if c>0: put(sym,d,*(float(x) for x in r[1:5]),float(r[5])*c,5)
    n+=1
print('hualiu',n)
n=0
for f in glob.glob(base+'Shenhan01-sys__Fabius/ledger/bars/spot_*USDT_1d.csv'):
    sym=os.path.basename(f)[5:-11]
    for r in csv.reader(open(f)):
        if r[0]=='t': continue
        c=float(r[4]); put(sym,ms(int(r[0])),*(float(x) for x in r[1:5]),float(r[5])*c,6)
    n+=1
print('fabius',n)
n=0
for f in glob.glob(base+'mokka86coffee__sleeping_alts_screener_final/claude/research/tvd/*USDT.P_1D.json'):
    sym=os.path.basename(f)[:-len('USDT.P_1D.json')]
    if sym.startswith('1000') or sym not in C and sym not in ('HYPE','KAS','MNT','XMR','IP','JUP'): continue
    j=json.load(open(f))
    for r in j.get('bars') or []:
        d=ms(r[0]*1000); 
        put(sym,d,r[1],r[2],r[3],r[4],r[5]*r[4]*0.25,7)
    n+=1
print('tvd',n)
K=sorted(C)
A=lambda X:np.array([X[k] for k in K])
pickle.dump(dict(K=K,O=A(O),H=A(H),L=A(L),C=A(C),Q=A(Q),S=A(S),D0=D0,N=N),open('/tmp/research/alt/px.pkl','wb'))
print(len(K),'Paare')
