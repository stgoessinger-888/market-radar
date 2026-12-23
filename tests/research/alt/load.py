import csv, glob, os, sys, pickle, datetime as dt
import numpy as np
D0=dt.date(2016,1,1); D1=dt.date(2026,5,24); N=(D1-D0).days+1
P={};C={};V={}
cols={}
for f in sorted(glob.glob('/tmp/dl/cm/csv/*.csv')):
    k=os.path.basename(f)[:-4]
    with open(f,newline='') as fh:
        r=csv.reader(fh); h=next(r,None)
        if not h: continue
        ix={c:i for i,c in enumerate(h)}
        cols[k]=[c for c in h if c in('ReferenceRateUSD','PriceUSD','CapMrktEstUSD','CapMrktCurUSD','CapMrktFFUSD','volume_reported_spot_usd_1d')]
        ip=ix.get('ReferenceRateUSD'); ip2=ix.get('PriceUSD'); ic=ix.get('CapMrktCurUSD'); ic2=ix.get('CapMrktEstUSD'); iv=ix.get('volume_reported_spot_usd_1d')
        p=np.full(N,np.nan,np.float64);c=np.full(N,np.nan);v=np.full(N,np.nan);any_=False
        for row in r:
            try: d=(dt.date.fromisoformat(row[0][:10])-D0).days
            except Exception: continue
            if d<0 or d>=N: continue
            def g(i):
                if i is None or i>=len(row) or row[i]=='' : return np.nan
                try: return float(row[i])
                except: return np.nan
            x=g(ip)
            if x!=x: x=g(ip2)
            if x==x and x>0: p[d]=x; any_=True
            y=g(ic)
            if y!=y: y=g(ic2)
            c[d]=y; v[d]=g(iv)
        if any_: P[k]=p;C[k]=c;V[k]=v
keys=sorted(P)
pickle.dump(dict(keys=keys,P=np.array([P[k] for k in keys]),C=np.array([C[k] for k in keys]),V=np.array([V[k] for k in keys]),D0=D0,cols=cols),open('/tmp/research/alt/all.pkl','wb'))
print(len(keys),N)
