from sim import *
import sim
F='2018-09-01'; G='2022-01-01'
# Breite: Anteil der groessten 40 Coins (Marktwert), die ueber W Tage besser als BTC waren
def breadth(W=90,n=40):
    b=np.full(N,np.nan)
    for i in range(200,N):
        if wd[i]!=6: continue
        r=uni(i,'cap',100); s=RT[W][:,i]; ok=(r<n)&np.isfinite(s); ok[BI]=False
        if ok.sum()>=8: b[i]=np.mean(s[ok]>s[BI])
    return b
BR={W:breadth(W) for W in (30,60,90)}
for W in BR:
    x=BR[W][np.isfinite(BR[W])]; print('Breite',W,'Median %.2f'%np.median(x),'Anteil>0.5: %.2f'%np.mean(x>.5),'>0.75: %.2f'%np.mean(x>.75))
# Gleichgewichteter Alt-Korb (Top 20 nach Marktwert, woechentlich) relativ zu BTC je nach Breite
def fwd(i,h,n=20):
    r=uni(i,'cap',100); m=np.where((r<n))[0]; m=m[m!=BI]; j=min(i+1+h,N-1); a=C[m,i+1]; z=np.array([C[x,min(j,end[x])] for x in m]); return np.nanmean(z/a-1), B[j]/B[i+1]-1
for reg in ('alle','BTC>100T','BTC<100T'):
    for lo,hi in ((0,.25),(.25,.5),(.5,.75),(.75,1.01)):
        a=[];b=[]
        for i in range(di(F),N-32):
            if wd[i]!=6 or not np.isfinite(BR[30][i]): continue
            if reg=='BTC>100T' and not B[i]>BT[100][i]: continue
            if reg=='BTC<100T' and B[i]>BT[100][i]: continue
            if lo<=BR[30][i]<hi: x,y=fwd(i,28); a.append(x);b.append(y)
        if a: print(reg,f'Breite30 {lo:.2f}-{hi:.2f}: Wochen {len(a):3d}  Alt-Korb 4 Wochen Ø {np.mean(a)*100:+.1f} % Median {np.median(a)*100:+.1f} %  BTC Ø {np.mean(b)*100:+.1f} % Median {np.median(b)*100:+.1f} %')
