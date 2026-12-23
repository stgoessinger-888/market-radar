# Gemeinsamer Kalender (Krypto, 7 Tage): Signale je Markt auf eigenem Kalender, dann zusammengefuehrt
from t1 import *
TC=co['T']; NC=len(TC)
def to_cal(G,X):
    d=pd.Series(np.arange(len(G['T'])),G['T']).reindex(TC); r=np.full((X.shape[0],NC),np.nan if X.dtype==float else 0,dtype=X.dtype); ok=d.notna().to_numpy(); r[:,ok]=X[:,d[ok].astype(int).to_numpy()]; return r
def blk(G,rowsel,mask,rule):
    fam,p,k=rule; H={q:(v[rowsel] if isinstance(v,np.ndarray) and v.ndim==2 else v) for q,v in G.items()}; en,ex=sig(H,fam,p); en=en&mask
    with np.errstate(all='ignore'): S=H['C']/H['s200']
    return [to_cal(G,H['C']),to_cal(G,H['X']),to_cal(G,en.astype(np.uint8)),to_cal(G,ex.astype(np.uint8)),to_cal(G,H['V']),to_cal(G,S)]
allc=np.arange(co['C'].shape[0])
def coinblk(rmax,rule,rmin=0,reg=True): 
    m=(co['rank']>=rmin)&(co['rank']<rmax); m=m&btcup[None,:] if reg else m; use=np.where(m.any(1))[0]; return blk(co,use,m[use],rule),[co['K'][j] for j in use]
def etfblk(names,rule): r=np.array([ei[x] for x in names]); return blk(et,r,np.ones((len(r),1),bool),rule),list(names)
def join(bl):
    A=[np.vstack([b[0][i] for b in bl]) for i in range(6)]; return A,sum([b[1] for b in bl],[])
def go(bl,frm='2019-01-01',to=None,pct=.005,**kw):
    A,K=join(bl); a=np.searchsorted(TC,pd.Timestamp(frm)); b=NC if to is None else np.searchsorted(TC,pd.Timestamp(to)); p=pct if np.isscalar(pct) else np.array([pct[1] if k in et['K'] else pct[0] for k in K])
    k=kw.pop('k',3.); eq,tr,s=port(*A[:4],A[4],A[5],a,b,k=k,pct=p,minord=kw.pop('minord',5.),**kw); tr['K']=[K[int(m)] for m in tr.m]; tr['T0']=TC[tr.i.astype(int)]; tr['T1']=TC[tr.j.astype(int)]; return eq,tr,s,TC[a:b]
from t2 import fmt,yr
B55=('brk',(55,20),3); B20=('brk',(20,10),3); B100=('brk',(100,50),3)
if __name__=='__main__':
    print('BTC halten 2019-:'); 
    for frm in ('2018-01-01','2019-01-01','2022-01-01'):
        a=np.searchsorted(TC,pd.Timestamp(frm)); c=co['C'][co['ix']['BTC']][a:]; g=to_cal(et,et['C'])[ei['GLD']][a:]; g=g[np.isfinite(g)]; s=to_cal(et,et['C'])[ei['SPY']][a:]; s=s[np.isfinite(s)]
        print(frm,'BTC x%.2f DD %.0f%% | Gold x%.2f DD %.0f%% | SPY x%.2f DD %.0f%%'%(c[-1]/c[0],(1-c/np.maximum.accumulate(c)).max()*100,g[-1]/g[0],(1-g/np.maximum.accumulate(g)).max()*100,s[-1]/s[0],(1-s/np.maximum.accumulate(s)).max()*100))
    U={'Coins 1-10':lambda r:[coinblk(10,r)],'Coins 1-20 (App heute, ehrlich)':lambda r:[coinblk(20,r)],'Coins 1-20 + Gold':lambda r:[coinblk(20,r),etfblk(['GLD'],r)],'Coins 1-10 + Gold':lambda r:[coinblk(10,r),etfblk(['GLD'],r)],'Coins 1-10 + Gold + Silber':lambda r:[coinblk(10,r),etfblk(['GLD','SLV'],r)],'Coins 1-10 + Gold + SPY + QQQ':lambda r:[coinblk(10,r),etfblk(['GLD','SPY','QQQ'],r)],'Coins 1-10 + Gold,Silber,SPY,QQQ':lambda r:[coinblk(10,r),etfblk(['GLD','SLV','SPY','QQQ'],r)],'nur Gold':lambda r:[etfblk(['GLD'],r)],'nur Gold + Silber':lambda r:[etfblk(['GLD','SLV'],r)],'nur SPY + QQQ':lambda r:[etfblk(['SPY','QQQ'],r)],'Coins 1-5':lambda r:[coinblk(5,r)],'BTC + ETH + SOL-Klasse (1-3)':lambda r:[coinblk(3,r)]}
    for lab,kw in (('1 % Risiko, max 25 %, 5 Plaetze (App heute)',dict(risk=.01,cap=.25,maxpos=5)),('2 % Risiko, max 33 %, 5 Plaetze',dict(risk=.02,cap=.33,maxpos=5)),('je 20 % fest',dict(mode=1,cap=.2,maxpos=5))):
        for rn,r in (('55/20',B55),('20/10',B20)):
            print(f'\n#### {lab}, Ausbruch {rn}')
            for u,f in U.items():
                bl=f(r); print(f"{u:34s}",*[fmt(*go(bl,frm,**kw))[8:] + ' ||' for frm in ('2019-01-01','2022-01-01')])
