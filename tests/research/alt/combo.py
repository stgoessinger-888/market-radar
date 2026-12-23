from brk import *
import json
E=json.load(open('/tmp/research/alt/rot_eq.json'))
def daily(key):
    x=np.full(N,np.nan)
    for t,v in E[key]:
        i=di(t)
        if 0<=i<N: x[i]=v
    v=np.nan
    for i in range(N):
        if x[i]==x[i]: v=x[i]
        else: x[i]=v
    return x
RR={lv:daily(lv+'0') for lv in ('low','mid','high')}
def combo(lv='mid',frm='2018-09-01',to=None,share=.02,k=5,reg='100',n=40,mode='cap',H=60,trail=.35,exL=100,relW=90,minage=100,cost=.004,wday=6,only=None,asset=None,themes=None,tmax=None,rank=None):
    """Gesamtdepot: Rotation + je Coin share des Gesamtwerts (max k Coins)."""
    a=di(frm); e=min(N-1,di(to)) if to else N-1; R=1.0; h={}; eq=[]; tr=[]; pend=None; exm=[]; pot=[]
    onset=None if only is None else {ix[x] for x in only if x in ix}; rr=RR[lv]
    for i in range(a,e+1):
        px=C[:,i]
        if i>a and rr[i]==rr[i] and rr[i-1]==rr[i-1]: R*=rr[i]/rr[i-1]
        for m in list(h):
            if not np.isfinite(px[m]): p=h.pop(m); R+=p['u']*p['l']*(1-cost); tr.append((m,p['i'],i,p['p'],p['l'],'Ende'))
        for m in exm:
            if m in h: p=h.pop(m); R+=p['u']*px[m]*(1-cost); tr.append((m,p['i'],i,p['p'],px[m],'Aus'))
        exm=[]
        if pend:
            V=R+sum(p['u']*px[m] for m,p in h.items())
            for m in pend:
                if m in h or len(h)>=k or not np.isfinite(px[m]): continue
                if themes and tmax and sum(themes.get(K[q],'?')==themes.get(K[m],'?') for q in h)>=tmax: continue
                x=min(R,V*share); R-=x; h[m]=dict(u=x*(1-cost)/px[m],p=px[m],i=i,hi=px[m],l=px[m])
            pend=None
        for m,p in h.items():
            p['l']=px[m]; p['hi']=max(p['hi'],px[m])
            if trail and px[m]<p['hi']*(1-trail): exm.append(m)
        P=sum(p['u']*px[m] for m,p in h.items()); eq.append(R+P); pot.append(P/(R+P))
        if wd[i]==wday:
            on=True if reg=='none' else B[i]>BT[int(reg)][i]
            for m in h:
                if ((exL and np.nan_to_num(C[m,i]/SM[exL][m,i],nan=9)<1) or not on) and m not in exm: exm.append(m)
            if on:
                r=uni(i,mode,minage); s=RT[relW][:,i]; ok=(r<n)&(C[:,i]>=HI[H][:,i]*.999)&np.isfinite(s)&(np.nan_to_num(s,nan=-9)>s[BI]); ok[BI]=False
                c=[m for m in np.where(ok)[0] if m not in h and (onset is None or m in onset)]; c.sort(key=lambda m:-s[m]); pend=c
    return dict(eq=np.array(eq),a=a,trades=tr,pot=np.array(pot))
if __name__=='__main__':
    G='2022-01-01'
    def ln(name,A): m=np.mean(A,0); mn=np.min(A,0); mx=np.max(A,0); print(f'{name:42s} {m[0]:5.1f} ({mn[0]:.1f}..{mx[0]:.1f}) %/J  Rückg {m[1]:4.0f} ({mn[1]:.0f}) | seit 2022 {m[2]:5.1f} ({mn[2]:.1f}..{mx[2]:.1f}) {m[3]:4.0f} | Topf Ø {m[4]:.1f} % max {mx[5]:.0f} %')
    for lv in ('low','mid','high'):
        x=RR[lv]; a=di('2018-09-01'); s=st(x[a:]); s2=st(x[di(G):]); print(f'{lv}: ohne Topf {s[0]:.1f} %/J {s[1]:.0f} % | seit 2022 {s2[0]:.1f} {s2[1]:.0f}')
        for share,k in ((.01,5),(.02,3),(.02,5),(.03,5),(.05,3)):
            A=[]
            for d in range(7):
                o=combo(lv,share=share,k=k,wday=d); e=o['eq']; s=st(e); s2=st(e[di(G)-a:]); A.append((s[0],s[1],s2[0],s2[1],o['pot'].mean()*100,o['pot'].max()*100))
            ln(f'   {lv} je Coin {share*100:.0f} %, max {k}',np.array(A))
