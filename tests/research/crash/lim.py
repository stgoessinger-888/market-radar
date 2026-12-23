from lib import *
# Stehende Limit-Kauforders: jeden Abend um 21 Uhr (20 Uhr UTC) neu gesetzt, 24 Stunden gültig
ev=np.where((T%86400==20*3600)&(yr>=2017))[0]; ev=ev[ev+1441<N]
def run(a,fix=None,y0=2017,quiet=False):
    F=[];Lp=[]
    for i in ev:
        if yr[i]<y0: continue
        s=Sd[min(day[i]+1,len(Sd)-1)]  # Spanne inklusive des laufenden Tages (näherungsweise: Wert des nächsten Tagesbeginns)
        lim=C[i]*(1-(fix if fix else a*s)); w=L[i+1:i+1441]; j=np.argmax(w<=lim)
        if w[j]<=lim: F.append(i+1+j); Lp.append(min(lim,O[i+1+j]))
    F=np.array(F);Lp=np.array(Lp)
    if len(F)==0: return
    def r(h): j=F+h; ok=j<N; x=C[np.minimum(j,N-1)]/Lp-1; x[~ok]=np.nan; return x
    lo=np.array([L[f:min(N,f+1440)].min() for f in F])/Lp-1
    print(f"{'fest '+format(fix,'.0%') if fix else 'a='+str(a)}: {len(F)} Käufe je Jahr {pd.Series(yr[F]).value_counts().sort_index().to_dict()} | 1h {st(r(60))} 1T {st(r(1440))} 7T {st(r(10080))} 30T {st(r(43200))} 90T {st(r(129600))} | Tief danach 24h Median {np.median(lo)*100:.1f}% schlechtestes Viertel {np.percentile(lo,25)*100:.1f}%")
    return F,Lp
for a in (1,1.5,2,2.5,3,4): run(a)
for f in (.06,.08,.10,.12,.15,.20,.25): run(0,f)
print('ab 2021'); 
for a in (1.5,2,2.5,3): run(a,y0=2021)
for f in (.08,.10,.12,.15): run(0,f,y0=2021)
