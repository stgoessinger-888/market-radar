from final import *
F='2018-01-01'
print('Zeitraum',F,'bis',day(N-1))
for lv,s_ in (('low',.01),('mid',.02),('high',.03)):
    x=RR[lv][di(F):]; q=st(x); q2=st(RR[lv][di(G):]); y=years(x,di(F))
    A=[];Y=[];Z=[]
    for d in range(7):
        o=fin(lv=lv,share=s_,capc=3*s_,frm=F,wday=d); e=o['eq'];a=o['a']; s=st(e); s2=st(e[di(G)-a:]); w=np.array([q_/p-1 for _,_,_,p,q_,_ in o['trades']]); A.append((*s,*s2,o['pot'].mean()*100,o['pot'].max()*100,len(w),(w>0).mean()*100,w[w>0].mean()*100,w[w<=0].mean()*100,(w>1).mean()*100)); Y.append(years(e,a)); Z.append(st(e[:di('2022-01-01')-a]))
    A=np.array(A); m=A.mean(0); 
    print(f"\n{lv}: ohne Topf 1000 -> {1000*q[2]:.0f} ({q[0]:.1f} %/J, {q[1]:.0f} %), seit 2022 {q2[0]:.1f} %/J {q2[1]:.0f} % x{q2[2]:.2f}")
    print(f"   mit Topf 1000 -> Ø {1000*m[2]:.0f} ({1000*A[:,2].min():.0f}..{1000*A[:,2].max():.0f}), {m[0]:.1f} %/J ({A[:,0].min():.1f}..{A[:,0].max():.1f}), Rückgang Ø {m[1]:.0f} schlimmster {A[:,1].min():.0f} | seit 2022 {m[3]:.1f} ({A[:,3].min():.1f}..{A[:,3].max():.1f}) {m[4]:.0f} ({A[:,4].min():.0f}) x{m[5]:.2f}")
    print(f"   Topf Ø {m[6]:.1f} % max {A[:,7].max():.0f} % | Käufe {m[8]:.0f} | Treffer {m[9]:.0f} % | Gewinn Ø {m[10]:+.0f} % | Verlust Ø {m[11]:+.0f} % | verdoppelt {m[12]:.0f} %"); print('   Jahre ohne',y); print('   Jahre mit ',{k:round(np.mean([q_[k] for q_ in Y]),1) for k in Y[0]}); print('   Sonntag',tuple(round(float(v),2) for v in A[6][:6]))
