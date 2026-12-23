from reg import *
print('\n===== PLAN =====')
# Ein Bezugskurs je Abend (20 Uhr UTC), neu nur bei mehr als 5 % Abweichung. Drei Teile bei -15/-20/-25 %.
def plan(y0,lv=(.15,.20,.25),z=.05,exitd=3,tp=None,hold=True,cash=1.0,verbose=False,refill=True):
    ev=np.where((T%86400==20*3600)&(yr>=y0))[0]; ev=ev[ev+1441<N]; ref=None; left=3; B=[]; used=set(); lastfill=-10**9
    for i in ev:
        p=C[i]
        if ref is None or abs(p/ref-1)>z: ref=p; used=set()
        # Teile werden wieder frei: nach dem Verkauf (3 Tage) bzw. nach 30 Tagen (Kaufzone: neues Geld)
        w=slice(i+1,i+1441); 
        for k,th in enumerate(lv):
            if k in used: continue
            lim=ref*(1-th); j=int(np.argmax(L[w]<=lim))
            if L[i+1+j]<=lim:
                f=i+1+j; act=[b for b in B if f-b[0]<(43200 if b[3] else exitd*1440)]
                if len(act)>=3: continue
                used.add(k); B.append((f,min(lim,O[f]),k,reg(f)=='Kaufzone'))
    R=[]
    for f,p,k,zn in B:
        e=min(N-1,f+(525600 if (zn and hold) else exitd*1440)); r=C[e]/p-1-.002; dd=L[f:min(N,f+43200)].min()/p-1; R.append((f,p,k,zn,r,dd,e))
    return R
for y0 in (2017,2021):
    R=plan(y0); n=len(R); print(f"ab {y0}: {n} Käufe, je Teil {[sum(1 for r in R if r[2]==k) for k in range(3)]}, Tage mit Kauf {len(set(day[r[0]] for r in R))}")
    a=[r for r in R if not r[3]]; b=[r for r in R if r[3]]
    print('  außerhalb der Kaufzone, Verkauf nach 3 Tagen: Ø %+.1f%%, Median %+.1f%%, Treffer %d%%, schlechtester %+.0f%%, n=%d'%(np.mean([r[4] for r in a])*100,np.median([r[4] for r in a])*100,np.mean([r[4]>0 for r in a])*100,min(r[4] for r in a)*100,len(a)))
    if b: print('  in der Kaufzone, 1 Jahr behalten (oder bis heute):',[f"{pd.Timestamp(T[r[0]],unit='s').strftime('%d.%m.%Y')} {r[1]:.0f} {r[4]*100:+.0f}%" for r in b])
    print('  tiefster Stand in den 30 Tagen nach dem Kauf: Median %.0f%%, schlechtestes Viertel %.0f%%, schlimmster %.0f%%'%(np.median([r[5] for r in R])*100,np.percentile([r[5] for r in R],25)*100,min(r[5] for r in R)*100))
    s=sum(r[4]/3 for r in a); print('  Gewinn auf die Crash-Kasse aus den kurzen Käufen zusammen: %+.0f%% in %.1f Jahren'%(s*100,(2027-y0)))
R=plan(2017)
print('Letzte Fälle:'); 
for f,p,k,zn,r,dd,e in R[-14:]: print('  ',pd.Timestamp(T[f],unit='s',tz='UTC').tz_convert('Europe/Vienna').strftime('%a %d.%m.%Y %H:%M'),f"Teil {k+1} bei {p:.0f} | 1T {(C[min(N-1,f+1440)]/p-1)*100:+.0f}% 3T {(C[min(N-1,f+4320)]/p-1)*100:+.0f}% 7T {(C[min(N-1,f+10080)]/p-1)*100:+.0f}% heute {(C[-1]/p-1)*100:+.0f}% tiefster 30T {dd*100:.0f}%",'Kaufzone' if zn else '')
# Statistik nur Teil 1
F1=np.array([r[0] for r in R if r[2]==0]);P1=np.array([r[1] for r in R if r[2]==0]); print('Teil 1: n',len(F1),'1T',st(ret(F1,P1,1440)),'3T',st(ret(F1,P1,4320)),'7T',st(ret(F1,P1,10080)),'30T',st(ret(F1,P1,43200)))
r1=ret(F1,P1,1440); print('höher nach 1 Tag:',int((r1>0).sum()),'von',len(r1)); hr=(pd.to_datetime(T[F1],unit='s',utc=True).tz_convert('Europe/Vienna').hour); print('Uhrzeit Wien der Käufe Teil 1:',pd.Series(np.where((hr>=23)|(hr<7),'Nacht 23–7',np.where(hr<15,'7–15','15–23'))).value_counts().to_dict())
# Wie schnell? Minuten vom Kaufkurs bis +3 % darüber und Dauer unter dem Kaufkurs in den ersten 24 h
rec=[]; 
for f,p in zip(F1,P1): w=C[f:f+1440]; k=np.argmax(w>=p*1.03); rec.append(k if w[k]>=p*1.03 else 1441)
print('Minuten bis der Kurs wieder 3 % über dem Kaufkurs stand: Median',int(np.median(rec)),'Viertel',int(np.percentile(rec,25)),int(np.percentile(rec,75)))
