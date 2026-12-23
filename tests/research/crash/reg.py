from lib import *
# Crash-Käufe nach Marktlage: überhitzt/über 200-Tage-Linie, darunter, in der Kaufzone
dc=g.c.reindex(range(int(day[-1])+1)).ffill(); ma200=dc.rolling(200).mean(); w200=dc.rolling(1400,min_periods=1000).mean(); gma=np.exp(np.log(dc).rolling(200).mean())
age=(np.arange(len(dc))+T[0]/86400)-14247; growth=10**(5.84*np.log10(age)-17.01)  # AHR999, 3.1.2009 = Tag 14247
ahr=(dc/gma)*(dc/growth); mayer=dc/ma200; sig=((mayer<.8).astype(int)+(dc<=1.1*w200).astype(int)+(ahr<.45).astype(int)); zone=(sig>=2).values; above=(dc>ma200).values
def reg(i): d=day[i]-1; return 'Kaufzone' if zone[d] else 'über 200T' if above[d] else 'unter 200T'
def fills(th,z,y0=2017):
    ev=np.where((T%86400==20*3600)&(yr>=y0))[0]; ev=ev[ev+1441<N]; ref=None; block=-1; F=[];P=[]
    for i in ev:
        p=C[i]
        if ref is None or abs(p/ref-1)>z: ref=p
        if i<block: continue
        lim=ref*(1-th); w=L[i+1:i+1441]; j=int(np.argmax(w<=lim))
        if w[j]<=lim: F.append(i+1+j); P.append(min(lim,O[i+1+j])); ref=None; block=i+1440
    return np.array(F),np.array(P)
def ret(F,P,h): j=F+h; x=C[np.minimum(j,N-1)]/P-1; x=x.astype(float); x[j>=N]=np.nan; return x
print('Kaufzonen-Tage je Jahr:',{int(y):int(v) for y,v in pd.Series(zone,index=pd.to_datetime((np.arange(len(zone))+D0)*86400,unit='s').year).groupby(level=0).sum().items() if y>=2015})
for th in (.12,.15,.20):
    F,P=fills(th,.05); rg=np.array([reg(i) for i in F])
    for k in ('über 200T','unter 200T','Kaufzone'):
        m=rg==k
        if m.sum(): print(f"Limit -{th:.0%} {k:10s} n={m.sum():2d} {pd.Series(yr[F[m]]).value_counts().sort_index().to_dict()} | 1T {st(ret(F[m],P[m],1440))} 3T {st(ret(F[m],P[m],4320))} 7T {st(ret(F[m],P[m],10080))} 30T {st(ret(F[m],P[m],43200))} 90T {st(ret(F[m],P[m],129600))} 365T {st(ret(F[m],P[m],525600))}")
# Alarm (−15 % vom 24h-Hoch, Kauf nach 10 Minuten)
mx=roll(C,1440)
for th in (.15,.20):
    e=events(C/mx-1,th,2880)+10; rg=np.array([reg(i) for i in e])
    for k in ('über 200T','unter 200T','Kaufzone'):
        m=rg==k; x=e[m]
        if m.sum(): print(f"Alarm -{th:.0%}, 10 Min später {k:10s} n={m.sum():2d} | 1T {st(fwd(x,1440))} 3T {st(fwd(x,4320))} 7T {st(fwd(x,10080))} 30T {st(fwd(x,43200))} 90T {st(fwd(x,129600))} 365T {st(fwd(x,525600))}")
# Ausstieg: Verkauf bei +x % oder nach Tagen, sonst zum Schlusskurs
print('Ausstieg nach Limit-Kauf -15 % (Ø je Kauf, Gebühren 0,2 %):'); F,P=fills(.15,.05)
for tp in (None,.05,.08,.10,.15):
    for d in (1,3,7,14,30):
        r=[]
        for f,p in zip(F,P):
            e=min(N-1,f+1440*d); 
            if f+1440*d>=N: continue
            if tp:
                k=int(np.argmax(H[f+1:e+1]>=p*(1+tp)))
                if H[f+1+k]>=p*(1+tp): r.append(tp-.002); continue
            r.append(C[e]/p-1-.002)
        r=np.array(r); print(f"  Ziel {'–' if not tp else format(tp,'.0%'):>4} max {d:2d} Tage: Ø {r.mean()*100:+.1f}% Median {np.median(r)*100:+.1f}% Treffer {(r>0).mean()*100:.0f}% schlechtester {r.min()*100:.0f}% n={len(r)}", end=' |' if d!=30 else '\n')
