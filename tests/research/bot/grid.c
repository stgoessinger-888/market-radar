// Grid-Bot (Spot): Zelle i kauft bei L[i], verkauft bei L[i+1]. Neustart, wenn der Kurs den Bereich verlaesst (unten mit Stop oder halten)
#include <math.h>
#include <stdlib.h>
double grid(int N,const double*O,const double*H,const double*Lw,const double*C,double start,double range,double sp,double fee,int stopout,double*eq,double*st){
  int n=(int)floor(2*log(1+range)/log(1+sp)+.5); if(n>400)n=400; double L[402]; char f[402]; double u[402]; double cash=start,fees=0; long fills=0,rest=0; double wins=0;
  int alive=0;
  for(int t=0;t<N;t++){
    if(!alive){ double p=O[t]; for(int i=0;i<=n;i++)L[i]=p*pow(1+sp,i-n/2.0); double c=cash/n; for(int i=0;i<n;i++){f[i]=0;u[i]=0; if(L[i]>=p*0.99999){ double k=c; u[i]=k*(1-fee)/p; f[i]=1; cash-=k; fees+=k*fee; fills++; } } alive=1; rest++; }
    double path[4]; path[0]=O[t]; if(C[t]>=O[t]){path[1]=Lw[t];path[2]=H[t];}else{path[1]=H[t];path[2]=Lw[t];} path[3]=C[t];
    for(int q=1;q<4;q++){ double a=path[q-1],b=path[q];
      if(b<a){ for(int i=n-1;i>=0;i--) if(!f[i]&&L[i]<a+1e-12&&L[i]>=b){ int empty=0; double inv=0; for(int j=0;j<n;j++) if(!f[j])empty++; double c=cash/(empty>0?empty:1); u[i]=c*(1-fee)/L[i]; f[i]=1; cash-=c; fees+=c*fee; fills++; } }
      else if(b>a){ for(int i=0;i<n;i++) if(f[i]&&L[i+1]>a-1e-12&&L[i+1]<=b){ double v=u[i]*L[i+1]; cash+=v*(1-fee); fees+=v*fee; f[i]=0; u[i]=0; fills++; wins++; } } }
    double v=cash; for(int i=0;i<n;i++) if(f[i]) v+=u[i]*C[t]; eq[t]=v;
    if(C[t]>L[n]||(stopout&&C[t]<L[0]*(1-0.02))){ for(int i=0;i<n;i++) if(f[i]){ double w=u[i]*C[t]; cash+=w*(1-fee); fees+=w*fee; fills++; } alive=0; }
  }
  st[0]=fees; st[1]=fills; st[2]=rest; st[3]=wins; return eq[N-1]; }
