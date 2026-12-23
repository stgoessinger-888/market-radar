import numpy as np, pandas as pd, pickle, os, sys
sys.path.insert(0,'/tmp/bot/src'); from lib import *; import data
def clean(G):
    C=G['C']
    for m in range(C.shape[0]):
        f=np.where(np.isfinite(C[m]))[0]; c=C[m,f]
        for i in range(1,len(f)-1):
            a=c[i]/c[i-1]-1; b=c[i+1]/c[i]-1
            if abs(a)>.22 and abs(b)>.18 and a*b<0 and abs(c[i+1]/c[i-1]-1)<.08:
                for k in 'OHLC':
                    if k in G: G[k][m,f[i]]=c[i-1]
                c[i]=c[i-1]
    return G
def prep(G):
    C=G['C']; M,N=C.shape
    if 'O' not in G: # nur Schlusskurse: Ausfuehrung zum naechsten Schluss, Schwankung aus Schlusskursen geschaetzt
        G['X']=np.full((M,N),np.nan); G['X'][:,:-1]=C[:,1:]; d=np.abs(C-shift(C)); G['V']=1.6*pd.DataFrame(d.T).ewm(alpha=1/20,min_periods=20,adjust=False).mean().to_numpy().T
    else:
        G['X']=np.full((M,N),np.nan); G['X'][:,:-1]=G['O'][:,1:]; G['V']=atr(G['H'],G['L'],C,20)
    for n in (5,20,50,100,200): G['s%d'%n]=sma(C,n)
    return G
def load():
    p='/tmp/bot/out/groups.pkl'
    if os.path.exists(p): return pickle.load(open(p,'rb'))
    R={}
    co=data.coins(); C=co['C']; M,N=C.shape
    r=np.full((M,N),10**6)
    import eng, importlib; sys.path.append('/tmp/research/alt'); import sim as S
    for i in range(0,N): 
        if i%7==0 or i==N-1: q=S.uni(i,'both',100); last=q
        r[:,i]=np.minimum(last,10**6)
    r[:,1:]=r[:,:-1]; co['rank']=r
    co=prep(co); R['coins']=co
    for nm,L in (('etf',['GLD','SLV','PPLT','PALL','CPER','USO','BNO','UNG','UGA','DBA','CORN','WEAT','SOYB','CANE','DBB','DBC','SPY','QQQ','IWM','SMH','FEZ','EWG','GDX','TLT','BIL']),):
        R[nm]=prep(clean(data.etf(L)))
    s=data.sp500(); s=prep(s); R['sp']=s
    pickle.dump(R,open(p,'wb')); return R
def sig(G,fam,p):
    C=G['C']; s2=G['s200']; f=np.isfinite(C)
    with np.errstate(all='ignore'):
        if fam=='brk': n,m=p; hi=shift(roll(C,n,'max')); lo=shift(roll(C,m,'min')); en=(C>hi)&(C>s2); ex=C<lo
        elif fam=='ma': n=p; s=sma(C,n); en=(C>s)&(shift(C)<=shift(s)); ex=C<s
        elif fam=='mom': n=p; a=C/shift(C,n)-1; en=(a>0)&(shift(a)<=0)&(C>s2); ex=a<0
        elif fam=='rsi2': lim=p; r=rsi(C,2); en=(r<lim)&(C>s2); ex=C>G['s5']
        elif fam=='red3': d=C<shift(C); en=d&(shift(d.astype(float))==1)&(shift(d.astype(float),2)==1)&(C>s2); ex=C>shift(C)
        elif fam=='bb': sd=roll(C,20,'std'); en=(C<G['s20']-p*sd)&(C>s2); ex=C>G['s20']
        elif fam=='rsi14': r=rsi(C,14); en=(r<p); ex=r>50
    return en&f,ex&f
if __name__=='__main__':
    R=load(); print({k:(v['C'].shape,str(v['T'][0])[:10],str(v['T'][-1])[:10]) for k,v in R.items()})
    r=R['coins']['rank']; K=R['coins']['K']; 
    for d in ('2018-06-01','2020-06-01','2022-06-01','2024-06-01','2026-06-01','2026-12-01'):
        i=np.searchsorted(R['coins']['T'],pd.Timestamp(d)); o=np.argsort(r[:,i])[:10]; print(d,[K[x] for x in o],'Raenge 40-149:',((r[:,i]>=40)&(r[:,i]<150)).sum())
