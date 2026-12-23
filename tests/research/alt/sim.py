from eng import *
INF=10**9
def ranks(X,i,minage):
    v=np.where(np.isfinite(X[:,i])&(age[:,i]>=minage)&np.isfinite(C[:,i]),X[:,i],-1); o=np.argsort(-v); r=np.full(M,INF); 
    for n,a in enumerate(o):
        if v[a]<=0: break
        r[a]=n
    return r
_rc={}
def uni(i,mode,minage):
    k=(i,mode,minage)
    if k not in _rc:
        rv=ranks(V30,i,minage)
        if mode=='vol': r=rv
        else:
            rc=ranks(CAP,i,minage); r=np.maximum(rc,rv) if mode=='both' else rc
        _rc[k]=r
    return _rc[k]
BI=ix['BTC']
def run(frm='2018-07-01',to=None,reg='200',L=100,W=90,rel=True,k=3,n=40,mode='both',minage=100,keep=0,cost=0.003,wday=6,stop=None,step=7,cash=True,exclude=(),detail=False,minret=0.0,volw=False,only=None,trail=None,lag=1,cap1=None):
    """Signal: Schluss am Wochentag wday (6=So), Kauf zum Schluss am naechsten Tag. Topf startet mit 1."""
    a=di(frm); e=min(N-1,di(to)) if to else N-1
    cash_=1.0; h={}; eq=np.full(N,np.nan); trades=[]; exset={ix[x] for x in exclude if x in ix}|{BI}; onset={ix[x] for x in only if x in ix} if only else None
    pend=None; cnt=0; inv=0
    for i in range(a,e+1):
        # ausfuehren (Signal von gestern)
        px=C[:,i]
        val=lambda:cash_+sum(u*(px[m] if np.isfinite(px[m]) else hh['l']) for m,(u,hh) in h.items())
        # Reihenende: verkaufen zum letzten Kurs
        for m in list(h):
            if not np.isfinite(px[m]): u,hh=h.pop(m); cash_+=u*hh['l']*(1-cost); trades.append((m,hh['i'],i,hh['p'],hh['l'],'Ende'))
        # Stop auf Schlussbasis, Ausfuehrung heute
        if stop or trail:
            for m in list(h):
                u,hh=h[m]; hh['hi']=max(hh['hi'],px[m])
                if (stop and px[m]<hh['p']*(1-stop)) or (trail and px[m]<hh['hi']*(1-trail)):
                    h.pop(m); cash_+=u*px[m]*(1-cost); trades.append((m,hh['i'],i,hh['p'],px[m],'Stop')); hh['x']=1
        if pend is not None and i==pend[0]:
            want=pend[1]; V=val(); tgt={m:V*w for m,w in want.items() if np.isfinite(px[m])}
            for m in list(h):
                if m not in tgt: u,hh=h.pop(m); cash_+=u*px[m]*(1-cost); trades.append((m,hh['i'],i,hh['p'],px[m],'Regel'))
            for m,x in tgt.items():
                if m in h:
                    continue # laufende Position nicht nachstellen
                buy=min(cash_,x)
                if buy<=1e-9: continue
                cash_-=buy; h[m]=(buy*(1-cost)/px[m],{'p':px[m],'i':i,'hi':px[m],'l':px[m]}); cnt+=1
            pend=None
        for m,(u,hh) in h.items(): hh['l']=px[m]
        eq[i]=val(); inv+=1-cash_/eq[i]
        if wd[i]==wday and ((i//7)%(step//7)==0):
            on=True
            if reg in ('50','100','150','200'): on=B[i]>BT[int(reg)][i]
            elif reg=='gc': on=BT[50][i]>BT[200][i] and B[i]>BT[50][i]
            elif reg=='none': on=True
            sel=[]
            if on:
                r=uni(i,mode,minage); ok=(r<n)
                if L: ok&=np.nan_to_num(C[:,i]/SM[L][:,i])>1
                s=RT[W][:,i].copy(); bm=RT[W][BI,i]
                ok&=np.isfinite(s); 
                if rel: ok&=np.nan_to_num(s,nan=-9)>bm+minret
                else: ok&=np.nan_to_num(s,nan=-9)>minret
                for x in exset: ok[x]=False
                if onset is not None:
                    mk=np.zeros(M,bool); mk[list(onset)]=True; ok&=mk
                c=np.where(ok)[0]; c=c[np.argsort(-s[c])]
                if keep:
                    # Halten, solange unter den besten k+keep
                    top=list(c[:k+keep]); hold=[m for m in h if m in top]; sel=hold[:k]+[m for m in c if m not in hold][:max(0,k-len(hold))]
                else: sel=list(c[:k])
            w={}
            if sel:
                if volw:
                    sd=np.array([np.nanstd(lr[m,max(0,i-60):i+1]) for m in sel]); ww=(1/sd); ww=ww/ww.sum()*len(sel)/k; w={m:float(x) for m,x in zip(sel,ww)}
                else: w={m:1/k for m in sel}
                if cap1: w={m:min(x,cap1) for m,x in w.items()}
            pend=(i+lag,w)
    out=dict(eq=eq[a:e+1],a=a,trades=trades,buys=cnt,inv=inv/(e-a+1))
    return out
def st(eq,a=None):
    eq=np.asarray(eq); n=len(eq); y=n/365.25; r=eq[-1]/eq[0]; pk=np.maximum.accumulate(eq); dd=(eq/pk-1).min(); return (r**(1/y)-1)*100,dd*100,r
def years(eq,a):
    o={};p=eq[0]
    for y in range(2017,2027):
        i=min(di(f'{y}-12-31')-a,len(eq)-1)
        if i<0: continue
        if (i>=0 and di(f'{y}-01-01')-a<len(eq)): o[y]=round((eq[i]/p-1)*100); p=eq[i]
    return o
def btcreg(frm,reg,to=None,cost=0.002,wday=6,lag=1):
    a=di(frm); e=di(to) if to else N-1; v=1.0; pos=False; eq=[]; want=None
    for i in range(a,e+1):
        if pos and i>a: v*=B[i]/B[i-1]
        if want is not None and i==want[0]:
            if want[1]!=pos: v*=1-cost; pos=want[1]
            want=None
        eq.append(v)
        if wd[i]==wday: want=(i+lag,(B[i]>BT[int(reg)][i]) if reg!='none' else True)
    return np.array(eq)
