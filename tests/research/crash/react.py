from plan import *
print('\n===== REAKTION =====')
R=plan(2017); F=np.array([r[0] for r in R if r[2]==0]); P=np.array([r[1] for r in R if r[2]==0]); zn=np.array([r[3] for r in R if r[2]==0])
def s2(F,P,h): x=ret(F,P,h); x=x[~np.isnan(x)]; return f"{np.median(x)*100:+.1f}% ({(x>0).sum()} von {len(x)})"
print('Limit-Order am Kaufkurs: 1T',s2(F,P,1440),'3T',s2(F,P,4320),'7T',s2(F,P,10080),'30T',s2(F,P,43200))
for d in (2,5,10,15,30,60): Q=C[F+d]; print(f'Marktkauf {d} Min nach der Berührung: Aufpreis Median {np.median(Q/P-1)*100:+.1f}% | 1T',s2(F+d,Q,1440),'3T',s2(F+d,Q,4320),'7T',s2(F+d,Q,10080))
# Nur kaufen, wenn der Kurs noch nahe am Kaufkurs ist (höchstens 3 % darüber)
for d in (5,10,15,30): Q=C[F+d]; m=Q<=P*1.03; print(f'nach {d} Min und höchstens 3 % über dem Kaufkurs: {m.sum()} von {len(m)} | 1T',s2(F[m]+d,Q[m],1440),'3T',s2(F[m]+d,Q[m],4320))
# Jahr für Jahr Teil 1
y=pd.Series(yr[F]).value_counts().sort_index().to_dict(); print('Teil 1 je Jahr',y)
r3=ret(F,P,4320)-.002; m=~zn; print('außerhalb Kaufzone 3 Tage, nur Teil 1: n',m.sum(),'Ø',round(np.mean(r3[m])*100,1),'Gewinn in',int((r3[m]>0).sum()),'Fällen; Verlustfälle Ø',round(np.mean(r3[m][r3[m]<0])*100,1))
w=[(pd.Timestamp(T[f],unit='s').strftime('%d.%m.%Y'),round(L[f:f+43200].min()/p*100-100)) for f,p in zip(F,P)]; print('größter Rückgang nach dem Kauf (30 Tage):',sorted(w,key=lambda x:x[1])[:6])
i=[k for k,f in enumerate(F) if yr[f]==2026][-1]; f=F[i]; print('Dez 2026:',pd.Timestamp(T[f],unit='s',tz='UTC').tz_convert('Europe/Vienna'),P[i],'Tief danach',L[f:].min(),pd.Timestamp(T[f+np.argmin(L[f:])],unit='s',tz='UTC').tz_convert('Europe/Vienna'))
# Bezugskurs dazu
ev=np.where((T%86400==20*3600)&(yr>=2026))[0]; ref=None
for q in ev:
    if ref is None or abs(C[q]/ref-1)>.05: ref=C[q]
    if T[q]>T[f]-3*86400 and T[q]<T[f]+86400*3: print('   Abend',pd.Timestamp(T[q],unit='s'),round(C[q]),'Bezug',round(ref),'Kaufkurs 1',round(ref*.85))
