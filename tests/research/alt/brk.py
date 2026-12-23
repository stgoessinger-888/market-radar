from sim import *
HI={n:None for n in (90,180,365)}
def rollmax(n):
    r=np.full((M,N),np.nan)
    from collections import deque
    X=np.where(np.isfinite(C),C,-1)
    import numpy.lib.stride_tricks as T
    p=np.concatenate([np.full((M,n-1),-1.0),X],1); r=T.sliding_window_view(p,n,axis=1).max(-1); return r
for n in (60,90,180): HI[n]=rollmax(n)
def runb(frm='2018-09-01',to=None,reg='100',n=40,mode='cap',H=90,k=5,trail=.3,exL=None,relW=90,minage=100,cost=.003,regexit=True,wday=6,alloc=None,only=None,cool=0):
    """Ausbruch: Wochenschluss auf neuem H-Tage-Hoch, staerker als BTC. Ausstieg: Schlusskurs trail unter Hoch seit Kauf (taeglich) oder unter exL-Linie (woechentlich) oder BTC-Regime aus."""
    a=di(frm); e=min(N-1,di(to)) if to else N-1; cash=1.0; h={}; eq=[]; tr=[]; pend=None; exm=[]
    onset=None if only is None else {ix[x] for x in only if x in ix}
    for i in range(a,e+1):
        px=C[:,i]
        for m in list(h):
            if not np.isfinite(px[m]): p=h.pop(m); cash+=p['u']*p['l']*(1-cost); tr.append((m,p['i'],i,p['p'],p['l'],'Ende'))
        for m in exm:
            if m in h: p=h.pop(m); cash+=p['u']*px[m]*(1-cost); tr.append((m,p['i'],i,p['p'],px[m],'Aus'))
        exm=[]
        if pend:
            V=cash+sum(p['u']*px[m] for m,p in h.items())
            for m in pend:
                if m in h or len(h)>=k or not np.isfinite(px[m]): continue
                x=min(cash,V/k); 
                if x<=1e-9: continue
                cash-=x; h[m]=dict(u=x*(1-cost)/px[m],p=px[m],i=i,hi=px[m],l=px[m])
            pend=None
        for m,p in h.items():
            p['l']=px[m]; p['hi']=max(p['hi'],px[m])
            if trail and px[m]<p['hi']*(1-trail): exm.append(m)
        eq.append(cash+sum(p['u']*px[m] for m,p in h.items()))
        if wd[i]==wday:
            on=True if reg=='none' else B[i]>BT[int(reg)][i]
            for m in h:
                if (exL and np.nan_to_num(C[m,i]/SM[exL][m,i],nan=9)<1) or (regexit and not on): 
                    if m not in exm: exm.append(m)
            if on:
                r=uni(i,mode,minage); s=RT[relW][:,i]; ok=(r<n)&(C[:,i]>=HI[H][:,i]*.999)&np.isfinite(s)&(np.nan_to_num(s,nan=-9)>s[BI]); ok[BI]=False
                c=[m for m in np.where(ok)[0] if m not in h and (onset is None or m in onset)]; c.sort(key=lambda m:-s[m]); pend=c
    return dict(eq=np.array(eq),a=a,trades=tr)
if __name__=='__main__':
    G='2022-01-01'
    for reg in ('100','200'):
        for n in (25,40,60):
            for H in (60,90,180):
                row=[]
                for trail,exL in ((.25,None),(.35,None),(None,50),(None,100),(.35,50)):
                    for k in (5,):
                        o=runb(reg=reg,n=n,H=H,k=k,trail=trail,exL=exL); s=st(o['eq']); s2=st(o['eq'][di(G)-o['a']:]); w=[x[4]/x[3]-1 for x in o['trades']]
                        row.append('%4.0f/%4.0f|%4.0f/%4.0f T%3d %2.0f%%'%(s[0],s[1],s2[0],s2[1],len(w),np.mean(np.array(w)>0)*100))
                print(f'reg{reg} n{n} H{H:3d}','  '.join(row))
