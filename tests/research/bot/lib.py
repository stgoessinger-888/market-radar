import ctypes, numpy as np, pandas as pd, datetime as dt
L=ctypes.CDLL('/tmp/bot/src/sim.so'); D=np.ctypeslib.ndpointer(np.float64,flags='C'); U=np.ctypeslib.ndpointer(np.uint8,flags='C')
L.trades.restype=ctypes.c_long; L.trades.argtypes=[ctypes.c_int,ctypes.c_int,D,D,U,U,D,ctypes.c_int,ctypes.c_int,ctypes.c_double,ctypes.c_int,ctypes.c_int,ctypes.c_double,D,ctypes.c_long]
L.port.restype=ctypes.c_long; L.port.argtypes=[ctypes.c_int,ctypes.c_int,D,D,U,U,D,D,ctypes.c_int,ctypes.c_int]+[ctypes.c_double]*4+[ctypes.c_int,D]+[ctypes.c_double]*2+[ctypes.c_int]*3+[D,D,ctypes.c_long,D]
f8=lambda x:np.ascontiguousarray(x,np.float64); u1=lambda x:np.ascontiguousarray(x,np.uint8)
def trades(C,X,en,ex,V,a,b,k=3.0,trail=1,maxhold=0,tp=0.0,maxtr=400000):
    M,N=C.shape; tr=np.zeros((maxtr,7)); n=L.trades(M,N,f8(C),f8(X),u1(en),u1(ex),f8(V),a,b,k,trail,maxhold,tp,tr,maxtr); assert n<=maxtr; return pd.DataFrame(tr[:n],columns=['m','i','j','e','x','R','mx'])
def port(C,X,en,ex,V,S,a,b,start=1000.,risk=.01,k=3.,cap=.25,maxpos=5,pct=.002,fix=0.,minord=0.,trail=1,maxhold=0,mode=0,maxtr=400000):
    M,N=C.shape; tr=np.zeros((maxtr,8)); eq=np.zeros(b-a); s=np.zeros(5); p=f8(np.full(M,pct) if np.isscalar(pct) else pct)
    n=L.port(M,N,f8(C),f8(X),u1(en),u1(ex),f8(V),f8(np.nan_to_num(S,nan=-1e9)),a,b,start,risk,k,cap,maxpos,p,fix,minord,trail,maxhold,mode,eq,tr,maxtr,s)
    return eq,pd.DataFrame(tr[:min(n,maxtr)],columns=['m','i','j','e','x','ret','R','cost']),dict(fees=s[0],orders=s[1],inv=s[2],open=s[3],skip=s[4])
# Hilfen auf M x N (Zeile = Wert), NaN-Luecken werden uebersprungen, wenn die Reihe luecken hat
def roll(C,n,fn):
    d=pd.DataFrame(C.T); r=getattr(d.rolling(n,min_periods=n),fn)(); return r.to_numpy().T
sma=lambda C,n:roll(C,n,'mean')
def shift(X,k=1):
    r=np.full_like(X,np.nan,dtype=float); r[:,k:]=X[:,:-k]; return r
def atr(H,Lw,C,n=20):
    pc=shift(C); tr=np.fmax(H-Lw,np.fmax(np.abs(H-pc),np.abs(Lw-pc))); d=pd.DataFrame(tr.T); return d.ewm(alpha=1/n,min_periods=n,adjust=False).mean().to_numpy().T
def rsi(C,n):
    d=np.diff(C,axis=1,prepend=np.nan); up=pd.DataFrame(np.where(d>0,d,0.*d).T).ewm(alpha=1/n,min_periods=n,adjust=False).mean().to_numpy().T; dn=pd.DataFrame(np.where(d<0,-d,0.*d).T).ewm(alpha=1/n,min_periods=n,adjust=False).mean().to_numpy().T
    with np.errstate(all='ignore'): return 100-100/(1+up/np.where(dn==0,1e-12,dn))
def stats(eq,per=365.25):
    y=len(eq)/per; r=eq[1:]/eq[:-1]-1; pk=np.maximum.accumulate(eq); return dict(end=eq[-1],cagr=(eq[-1]/eq[0])**(1/y)-1,dd=(1-eq/pk).max(),sh=r.mean()/(r.std()+1e-12)*np.sqrt(per))
