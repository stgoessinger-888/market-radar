from sweep import *
S_=ctypes.CDLL('/tmp/bot/src/short.so') if 'ctypes' in globals() else None
import ctypes; S_=ctypes.CDLL('/tmp/bot/src/short.so'); S_.ports.restype=ctypes.c_long; S_.ports.argtypes=[ctypes.c_int]*2+[D,D,U,U,D,D,D]+[ctypes.c_int]*2+[ctypes.c_double]*4+[ctypes.c_int,D,ctypes.c_double,D,D,ctypes.c_long,D]
def sblk(G,rowsel,mask,n,m):
    H={q:(v[rowsel] if isinstance(v,np.ndarray) and v.ndim==2 else v) for q,v in G.items()}; C=H['C']
    with np.errstate(all='ignore'): lo=shift(roll(C,n,'min')); hi=shift(roll(C,m,'max')); en=(C<lo)&(C<H['s200'])&mask; ex=C>hi; S=H['s200']/C
    return [to_cal(G,C),to_cal(G,H['X']),to_cal(G,en.astype(np.uint8)),to_cal(G,ex.astype(np.uint8)),to_cal(G,H['V']),to_cal(G,S)]
def gos(bl,dirs,frm,to=None,pct=.0006,fin=.0001,risk=.01,k=3.,cap=.25,maxpos=5):
    A,K=join(bl); d=np.concatenate([np.full(len(b[1]),x,float) for b,x in zip(bl,dirs)]); M=A[0].shape[0]; a=np.searchsorted(TC,pd.Timestamp(frm)); b=NC if to is None else np.searchsorted(TC,pd.Timestamp(to)); eq=np.zeros(b-a); tr=np.zeros((20000,6)); s=np.zeros(2)
    n=S_.ports(M,NC,f8(A[0]),f8(A[1]),u1(A[2]),u1(A[3]),f8(A[4]),f8(np.nan_to_num(A[5],nan=-1e9)),d,a,b,1000.,risk,k,cap,maxpos,f8(np.full(M,pct)),fin,eq,tr,20000,s); t=pd.DataFrame(tr[:n],columns=['m','i','j','ret','R','d']); return eq,t,s
def show(l,bl,dirs,**kw):
    r=[]
    for frm,to in (('2019-01-01','2022-01-01'),('2022-01-01',None),('2019-01-01',None)):
        eq,t,s=gos(bl,dirs,frm,to,**kw); y=len(eq)/365.25; pk=np.maximum.accumulate(eq); rr=eq[1:]/eq[:-1]-1; r.append(f"{((eq[-1]/1000)**(1/y)-1)*100:6.1f}%/J DD {(1-eq/pk).max()*100:3.0f}% Sh {rr.mean()/(rr.std()+1e-12)*19.1:5.2f} T {len(t)/y:4.0f} Ø {t.R.mean() if len(t) else 0:5.2f}R")
    print(f"{l:52s}",' | '.join(r))
if __name__=='__main__':
    bear=~btcup
    def cs(q,n,m,reg=True):
        mk=(co['rank']<q)&(bear[None,:] if reg else True); use=np.where(mk.any(1))[0]; return sblk(co,use,mk[use],n,m),[co['K'][j] for j in use]
    def es(names,n,m): r=np.array([ei[x] for x in names]); return sblk(et,r,np.ones((len(r),1),bool),n,m),names
    print('Futures-Kosten 0,06 % je Seite, Finanzierung 0,01 %/Tag bei Short; 1 % Risiko, max 25 %, 5 Plaetze')
    for n,m in ((55,20),(20,10),(100,50)):
        show(f'Short Coins 1-10, BTC unter 200T, {n}/{m}',[cs(10,n,m)],[-1]); show(f'Short Coins 1-3 {n}/{m}',[cs(3,n,m)],[-1]); show(f'Short Gold {n}/{m}',[es(['GLD'],n,m)],[-1]); show(f'Short Gold+Silber+SPY+QQQ+USO {n}/{m}',[es(['GLD','SLV','SPY','QQQ','USO'],n,m)],[-1])
        r=('brk',(n,m),3); show(f'Long Coins 1-10 + Gold {n}/{m} (gleiche Kosten)',[coinblk(10,r),etfblk(['GLD'],r)],[1,1]); show(f'Long + Short Coins 1-10 + Gold {n}/{m}',[coinblk(10,r),etfblk(['GLD'],r),cs(10,n,m),es(['GLD'],n,m)],[1,1,-1,-1])
    print('\nBTC-Filter fuer Long:'); 
    for nm,mk in (('200T',btcup),('100T',eng.B>eng.BT[100]),('ohne',np.ones(NC,bool))):
        m=(co['rank']<10)&mk[None,:]; use=np.where(m.any(1))[0]; b=(blk(co,use,m[use],B55),[co['K'][j] for j in use]); print(nm,f(two([b,etfblk(['GLD'],B55)],**P)))
    print('\nGold-Regel im Bot:'); c10=coinblk(10,B55)
    for nm,r in (('55/20 k3',B55),('20/10',B20),('100/50',B100)): print(nm,f(two([c10,etfblk(['GLD'],r)],risk=.01,cap=.25,maxpos=5)))
    print('ohne Gold',f(two([c10],risk=.01,cap=.25,maxpos=5)))
