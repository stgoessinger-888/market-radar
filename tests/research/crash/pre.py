from reg import *
print('\n===== VORWARNUNG =====')
ev=np.where((T%86400==20*3600)&(yr>=2017))[0]; ev=ev[ev+1441<N]
for pre in (.08,.10,.12):
    ref=None; A=[];B=0; ty=[]; tt=[]
    for i in ev:
        p=C[i]
        if ref is None or abs(p/ref-1)>.05: ref=p
        w=L[i+1:i+1441]; j=int(np.argmax(w<=ref*(1-pre)))
        if w[j]<=ref*(1-pre):
            A.append(i+1+j); k=int(np.argmax(w[j:]<=ref*.85)); hit=w[j+k]<=ref*.85; B+=hit; ty.append(yr[i])
            if hit: tt.append(k)
    y=pd.Series(ty).value_counts().sort_index().to_dict(); print(f"-{pre:.0%}: {len(A)} mal, je Jahr {y}; bis zum nächsten Abend auch -15 %: {B} ({B/len(A)*100:.0f}%), dazwischen Minuten Median {int(np.median(tt))}, Viertel {int(np.percentile(tt,25))}")
    F=np.array(A); print('   Kauf schon hier: 1T',st(fwd(F,1440)),'3T',st(fwd(F,4320)),'7T',st(fwd(F,10080)))
