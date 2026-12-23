// Handels-Simulation: Entscheidung zum Schluss von Tag t, Ausfuehrung zum Kurs X[t] (naechste Eroeffnung)
#include <math.h>
#include <stdlib.h>
#include <string.h>
#define A(P,m,t) P[(long)(m)*N+(t)]
// Einzeltrades je Wert, unabhaengig voneinander. tr: wert,ein,aus,einkurs,auskurs,R,maxhoch
long trades(int M,int N,const double*C,const double*X,const unsigned char*en,const unsigned char*ex,const double*V,int from,int to,double k,int trail,int maxhold,double tp,double*tr,long maxtr){
  long n=0;
  for(int m=0;m<M;m++){ int in=0,i0=0; double e=0,st=0,hi=0,at=0,s0=0,last=NAN;
    for(int t=from;t<to;t++){ double c=A(C,m,t); if(!(c==c)){ if(in&&t>i0+0){ // Reihe zu Ende: zum letzten Schluss raus
            int more=0; for(int j=t;j<to&&j<t+12;j++) if(A(C,m,j)==A(C,m,j)) more=1; if(!more){ if(n<maxtr){double*q=tr+n*7;q[0]=m;q[1]=i0;q[2]=t;q[3]=e;q[4]=last;q[5]=s0>0?(last-e)/s0:0;q[6]=hi/e-1;} n++; in=0; } } continue; }
      last=c;
      if(in){ if(c>hi)hi=c; if(k>0&&trail){ double s=hi-k*at; if(s>st)st=s; }
        int out=(k>0&&c<st)||A(ex,m,t)||(maxhold>0&&t-i0>=maxhold)||(tp>0&&c>=e*(1+tp));
        if(out||t==to-1){ double x=A(X,m,t); if(!(x==x))x=c; if(n<maxtr){double*q=tr+n*7;q[0]=m;q[1]=i0;q[2]=t;q[3]=e;q[4]=x;q[5]=s0>0?(x-e)/s0:0;q[6]=hi/e-1;} n++; in=0; }
      } else if(A(en,m,t)&&t<to-1){ double x=A(X,m,t),v=A(V,m,t); if(!(x==x)||!(v==v)||v<=0)continue; in=1;i0=t;e=x;at=v;st=x-k*v;s0=k>0?k*v:0;hi=x; }
    } }
  return n; }
typedef struct{int m,i0;double u,e,st,hi,at,s0,last,cost;}Pos;
// Konto mit begrenzten Plaetzen. mode 0: Risiko je Trade, 1: fester Anteil cap
long port(int M,int N,const double*C,const double*X,const unsigned char*en,const unsigned char*ex,const double*V,const double*S,int from,int to,double start,double risk,double k,double cap,int maxpos,const double*pct,double fix,double minord,int trail,int maxhold,int mode,double*eq,double*tr,long maxtr,double*sum){
  Pos p[256]; int np=0; double cash=start,fees=0,inv=0; long n=0,orders=0,skip=0; int*cd=malloc(sizeof(int)*M);
  for(int t=from;t<to;t++){ double v=cash;
    for(int j=0;j<np;j++){ double c=A(C,p[j].m,t); if(c==c)p[j].last=c; v+=p[j].u*p[j].last; }
    eq[t-from]=v; inv+=1-cash/v;
    // Ausstiege
    for(int j=0;j<np;j++){ Pos*q=&p[j]; double c=A(C,q->m,t); int out=0; double x;
      if(!(c==c)){ int more=0; for(int i=t;i<to&&i<t+12;i++) if(A(C,q->m,i)==A(C,q->m,i)) more=1; if(more)continue; out=1; x=q->last; }
      else { if(c>q->hi)q->hi=c; if(k>0&&trail){double s=q->hi-k*q->at; if(s>q->st)q->st=s;} out=(k>0&&c<q->st)||A(ex,q->m,t)||(maxhold>0&&t-q->i0>=maxhold); x=A(X,q->m,t); if(!(x==x))x=c; }
      if(t==to-1)out=0;
      if(out){ double val=q->u*x,f=val*pct[q->m]+fix; if(f>val)f=val; cash+=val-f; fees+=f; orders++; if(n<maxtr){double*w=tr+n*8;w[0]=q->m;w[1]=q->i0;w[2]=t;w[3]=q->e;w[4]=x;w[5]=(val-f)/q->cost-1;w[6]=q->s0>0?((val-f)-q->cost)/(q->u*q->s0):0;w[7]=q->cost;} n++; p[j]=p[--np]; j--; } }
    if(t>=to-1)break;
    // Einstiege, staerkste zuerst
    int nc=0; for(int m=0;m<M;m++) if(A(en,m,t)&&A(X,m,t)==A(X,m,t)&&A(V,m,t)>0){ int have=0; for(int j=0;j<np;j++) if(p[j].m==m)have=1; if(!have)cd[nc++]=m; }
    for(int a=1;a<nc;a++){int z=cd[a],b=a-1; double s=A(S,z,t); while(b>=0&&A(S,cd[b],t)<s){cd[b+1]=cd[b];b--;} cd[b+1]=z;}
    for(int a=0;a<nc&&np<maxpos&&np<256;a++){ int m=cd[a]; double x=A(X,m,t),at=A(V,m,t),val; 
      if(mode==0){ if(!(k*at>0)||k*at>=x){skip++;continue;} val=v*risk/(k*at)*x; if(val>v*cap)val=v*cap; } else val=v*cap;
      double av=(cash-fix)/(1+pct[m]); if(val>av)val=av; if(val<minord){skip++;continue;}
      double f=val*pct[m]+fix; cash-=val+f; fees+=f; orders++; Pos*q=&p[np++]; q->m=m;q->i0=t;q->u=val/x;q->e=x;q->at=at;q->st=x-k*at;q->s0=k>0?k*at:0;q->hi=x;q->last=x;q->cost=val+f; }
  }
  sum[0]=fees;sum[1]=orders;sum[2]=inv/(to-from);sum[3]=np;sum[4]=skip; free(cd); return n; }
