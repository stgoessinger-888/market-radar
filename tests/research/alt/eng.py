import pickle,numpy as np,datetime as dt,csv
d=pickle.load(open('/tmp/research/alt/clean.pkl','rb'));K,O,H,L,C,Q,start,end,D0,N=[d[k] for k in ['K','O','H','L','C','Q','start','end','D0','N']]
M=len(K); ix={k:j for j,k in enumerate(K)}
di=lambda s:(dt.date.fromisoformat(s)-D0).days
day=lambda i:str(D0+dt.timedelta(int(i)))
wd=np.array([(D0+dt.timedelta(i)).weekday() for i in range(N)])
q=np.nan_to_num(Q); cq=np.concatenate([np.zeros((M,1)),np.cumsum(q,1)],1)
Cf=C.copy()
# BTC ab 2016 aus Coin Metrics fuer 200-Tage-Linie
import os
btc=np.full(N+600,np.nan)
for r in csv.DictReader(open('/tmp/dl/cm/csv/btc.csv')):
    t=(dt.date.fromisoformat(r['time'][:10])-D0).days+600
    if 0<=t<N+600:
        v=r.get('ReferenceRateUSD') or r.get('PriceUSD')
        if v: btc[t]=float(v)
b=C[ix['BTC']]; btc[600:][np.isfinite(b)]=b[np.isfinite(b)]
def sma1(x,n):
    c=np.nancumsum(np.where(np.isfinite(x),x,0)); k=np.cumsum(np.isfinite(x)); r=np.full(len(x),np.nan); r[n:]=(c[n:]-c[:-n])/n; ok=np.zeros(len(x),bool); ok[n:]=(k[n:]-k[:-n])==n; r[~ok]=np.nan; return r
BT={n:sma1(btc,n)[600:] for n in (50,100,150,200)}; B=btc[600:]
def smaM(n):
    x=np.where(np.isfinite(C),C,0); c=np.concatenate([np.zeros((M,1)),np.cumsum(x,1)],1); k=np.concatenate([np.zeros((M,1)),np.cumsum(np.isfinite(C),1)],1)
    r=np.full((M,N),np.nan); r[:,n-1:]=(c[:,n:]-c[:,:-n])/n; ok=(k[:,n:]-k[:,:-n])==n; r[:,n-1:][~ok]=np.nan; return r
SM={n:smaM(n) for n in (20,50,100,150,200)}
def vol30(n):
    r=np.full((M,N),np.nan); r[:,n-1:]=(cq[:,n:]-cq[:,:-n])/n; return r
V30=vol30(30);V60=vol30(60)
lr=np.full((M,N),np.nan); lr[:,1:]=np.log(C[:,1:]/C[:,:-1])
def ret(n):
    r=np.full((M,N),np.nan); r[:,n:]=C[:,n:]/C[:,:-n]-1; return r
RT={n:ret(n) for n in (7,14,30,60,90,120,180)}
age=np.arange(N)[None,:]-start[:,None]
# Marktwert aus Coin Metrics
CM=pickle.load(open('/tmp/research/alt/all.pkl','rb')); off=(D0-CM['D0']).days; cmk={k:j for j,k in enumerate(CM['keys'])}
ALIAS={'TAO':'tao_bittensor','A':'a','S':'s','LUNA~0':'luna','LUNC':'luna','LUNA':'luna2','HYPE~0':'hype','ALCX~0':'alcx','ARDR~0':'ardr','CVC~0':'cvc','FTT~0':'ftt','JUP~0':'jup','KEY~0':'key','NFP~0':'nfp','POND~0':'pond','W':'w','T':'t','G':'g','SKY':'sky_sky','LIT':'lit','FTT':'ftt','GRAM':'ton','RE':'re'}
CAP=np.full((M,N),np.nan)
for m,k in enumerate(K):
    c=ALIAS.get(k,k.lower()); j=cmk.get(c)
    if j is None: continue
    x=CM['C'][j]; n=min(N,len(x)-off); CAP[m,:n]=x[off:off+n]
    last=np.where(np.isfinite(CAP[m]))[0]
    # fehlende Tage vorwärts füllen, ab Datenende mit Kurs fortschreiben
    v=np.nan
    for t in range(N):
        if np.isfinite(CAP[m,t]): v=CAP[m,t]; p=C[m,t]
        elif v==v and np.isfinite(C[m,t]) and p==p: CAP[m,t]=v*C[m,t]/p
CAP[~np.isfinite(C)]=np.nan
