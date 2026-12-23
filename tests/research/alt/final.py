# Endgueltige Regel: Wochencheck (Schluss Sonntag, Kauf Montag). Kauf: BTC ueber 100-Tage-Linie, Coin ueber eigener 100-Tage-Linie, Wochenschluss = hoechster Schluss der letzten 60 Tage, 90 Tage staerker als BTC.
# Verkauf: Coin oder BTC unter 100-Tage-Linie. Hoechstens 5 Coins, hoechstens 2 je Thema.
from combo import *
from themes import T
G='2022-01-01'
def fin(lv='mid',share=.02,k=5,frm='2018-09-01',to=None,n=40,H=60,ma=100,reg='100',relW=90,cost=.004,wday=6,tmax=2,only=None,mode='cap',own=True,minage=100,trailw=None,skip=(),capc=None,capp=None):
    a=di(frm); e=min(N-1,di(to)) if to else N-1; R=1.0; h={}; eq=[]; tr=[]; act=None; act2=False; cuts=[]; pot=[]; rr=RR[lv]; onset=None if only is None else {ix[x] for x in only if x in ix}; bad={ix[x] for x in skip if x in ix}
    for i in range(a,e+1):
        px=C[:,i]
        if i>a and rr[i]==rr[i] and rr[i-1]==rr[i-1]: R*=rr[i]/rr[i-1]
        for m in list(h):
            if not np.isfinite(px[m]): p=h.pop(m); R+=p['u']*p['l']*(1-cost); tr.append((m,p['i'],i,p['p'],p['l'],'Ende'))
        act2=bool(act)
        if act:
            out,cand=act
            for m in out:
                if m in h: p=h.pop(m); R+=p['u']*px[m]*(1-cost); tr.append((m,p['i'],i,p['p'],px[m],'Aus'))
            V=R+sum(p['u']*px[m] for m,p in h.items())
            for m in cand:
                if m in h or len(h)>=k or not np.isfinite(px[m]): continue
                if tmax and sum(T.get(K[q],K[q])==T.get(K[m],K[m]) for q in h)>=tmax: continue
                x=min(R,V*share); R-=x; h[m]=dict(u=x*(1-cost)/px[m],p=px[m],i=i,hi=px[m],l=px[m])
            act=None
        for m,p in h.items(): p['l']=px[m]; p['hi']=max(p['hi'],px[m])
        if act2 and (capc or capp):
            V=R+sum(p['u']*px[m] for m,p in h.items())
            if capc:
                for m,p in h.items():
                    z=p['u']*px[m]
                    if z>capc*V: d_=z-capc*V; p['u']-=d_/px[m]; R+=d_*(1-cost); cuts.append(i)
            if capp:
                P=sum(p['u']*px[m] for m,p in h.items())
                if P>capp*V:
                    f=capp*V/P
                    for m,p in h.items(): z=p['u']*px[m]*(1-f); p['u']*=f; R+=z*(1-cost)
                    cuts.append(i)
        P=sum(p['u']*px[m] for m,p in h.items()); eq.append(R+P); pot.append(P/(R+P))
        if wd[i]==wday:
            on=True if reg=='none' else B[i]>BT[int(reg)][i]; S=SM[ma][:,i]
            out=[m for m in h if not on or not (C[m,i]>S[m]) or (trailw and C[m,i]<h[m]['hi']*(1-trailw))]; cand=[]
            if on:
                r=uni(i,mode,minage); s=RT[relW][:,i]; ok=(r<n)&(C[:,i]>=HI[H][:,i]*.9999)&np.isfinite(s)&(np.nan_to_num(s,nan=-9)>s[BI]); ok[BI]=False
                if own: ok&=np.nan_to_num(C[:,i]/S,nan=0)>1
                cand=[m for m in np.where(ok)[0] if m not in h and m not in bad and (onset is None or m in onset)]; cand.sort(key=lambda m:-s[m])
            act=(out,cand)
    return dict(eq=np.array(eq),a=a,trades=tr,pot=np.array(pot),h=h,cuts=cuts)
def av(**kw):
    A=[]
    for d in range(7):
        o=fin(**{**kw,'wday':d}); e=o['eq'];a=o['a']; s=st(e); s2=st(e[di(G)-a:]) if a<di(G) else s; A.append((s[0],s[1],s2[0],s2[1],o['pot'].mean()*100,o['pot'].max()*100,len(o['trades'])))
    return np.array(A)
def ln(name,A): m=np.mean(A,0); mn=np.min(A,0); mx=np.max(A,0); print(f'{name:36s} {m[0]:5.1f} ({mn[0]:.1f}..{mx[0]:.1f}) %/J  Rückg {m[1]:4.0f} ({mn[1]:.0f}) | seit 2022 {m[2]:5.1f} ({mn[2]:.1f}..{mx[2]:.1f}) {m[3]:4.0f} | Topf Ø {m[4]:.1f} max {mx[5]:.0f} % | T {m[6]:.0f}')
if __name__=='__main__':
    ln('Regel mid 2 %',av()); ln('ohne Themenlimit',av(tmax=None)); ln('ohne eigene Linie',av(own=False)); ln('trail 35 % wöchentl.',av(trailw=.35)); ln('trail 50 %',av(trailw=.5))
    for n in (20,30,50,60): ln(f'n{n}',av(n=n))
    for H in (90,): ln(f'H{H}',av(H=H))
    for ma in (50,150,200): ln(f'Linie {ma}',av(ma=ma))
    for r in ('50','150','200'): ln(f'BTC-Linie {r}',av(reg=r))
    for w in (30,60,180): ln(f'Stärke {w} T',av(relW=w))
    for c in (.002,.01): ln(f'Kosten {c*100:.1f} %',av(cost=c))
    for lv,s in (('low',.01),('mid',.02),('high',.03)):
        x=RR[lv]; q=st(x[di('2018-09-01'):]); q2=st(x[di(G):]); print(f'{lv} ohne: {q[0]:.1f}/{q[1]:.0f} seit 2022 {q2[0]:.1f}/{q2[1]:.0f}'); ln(f'{lv} mit je {s*100:.0f} %',av(lv=lv,share=s))
    o=fin(); s=st(o['eq']); print('Sonntag: %.1f/%.0f x%.2f'%s, years(o['eq'],o['a'])); print('ohne   ',years(RR['mid'][o['a']:],o['a']))
    for m,a,b,p,q,w in o['trades']:
        if a>di('2023-06-01'): print(K[m],T.get(K[m]),day(a),day(b),'%+.0f %%'%((q/p-1)*100),end=' | ')
