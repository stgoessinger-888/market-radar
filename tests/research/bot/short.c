// Wie port(), aber je Wert Richtung d[m] = +1 / -1, Short mit voller Deckung (kein Hebel), Finanzierung fin je Tag
#include <math.h>
#include <stdlib.h>
#define A(P,m,t) P[(long)(m)*N+(t)]
typedef struct{int m,i0,d;double u,e,st,hi,at,last,cost;}Pos;
long ports(int M,int N,const double*C,const double*X,const unsigned char*en,const unsigned char*ex,const double*V,const double*S,const double*dir,int from,int to,double start,double risk,double k,double cap,int maxpos,const double*pct,double fin,double*eq,double*tr,long maxtr,double*sum){
  Pos p[256]; int np=0; double cash=start,fees=0,inv=0; long n=0; int*cd=malloc(sizeof(int)*M);
  for(int t=from;t<to;t++){ double v=cash;
    for(int j=0;j<np;j++){ double c=A(C,p[j].m,t); if(c==c)p[j].last=c; if(p[j].d<0){cash-=p[j].u*p[j].last*fin;v-=p[j].u*p[j].last*fin;} v+=p[j].u*(p[j].e+p[j].d*(p[j].last-p[j].e)); }
    eq[t-from]=v; inv+=1-cash/v; if(v<=0){for(int i=t;i<to;i++)eq[i-from]=1e-9;break;}
    for(int j=0;j<np;j++){ Pos*q=&p[j]; double c=A(C,q->m,t),x; int out=0; if(!(c==c)){int more=0;for(int i=t;i<to&&i<t+12;i++)if(A(C,q->m,i)==A(C,q->m,i))more=1;if(more)continue;out=1;x=q->last;}
      else{ if(q->d*(c-q->hi)>0)q->hi=c; double s=q->hi-q->d*k*q->at; if(q->d*(s-q->st)>0)q->st=s; out=(q->d*(c-q->st)<0)||A(ex,q->m,t); x=A(X,q->m,t); if(!(x==x))x=c; }
      if(t==to-1)out=0;
      if(out){ double f=q->u*x*pct[q->m]; cash+=q->u*(q->e+q->d*(x-q->e))-f; fees+=f; if(n<maxtr){double*w=tr+n*6;w[0]=q->m;w[1]=q->i0;w[2]=t;w[3]=q->d*(x/q->e-1);w[4]=(q->d*(x-q->e)*q->u-f)/(q->u*k*q->at);w[5]=q->d;} n++; p[j]=p[--np]; j--; } }
    if(t>=to-1)break; int nc=0; for(int m=0;m<M;m++) if(A(en,m,t)&&A(X,m,t)==A(X,m,t)&&A(V,m,t)>0){int have=0;for(int j=0;j<np;j++)if(p[j].m==m)have=1;if(!have)cd[nc++]=m;}
    for(int a=1;a<nc;a++){int z=cd[a],b=a-1;double s=A(S,z,t);while(b>=0&&A(S,cd[b],t)<s){cd[b+1]=cd[b];b--;}cd[b+1]=z;}
    for(int a=0;a<nc&&np<maxpos;a++){int m=cd[a];double x=A(X,m,t),at=A(V,m,t),val; if(!(k*at>0)||k*at>=x)continue; val=v*risk/(k*at)*x; if(val>v*cap)val=v*cap; double av=cash/(1+pct[m]); if(val>av)val=av; if(val<v*.005)continue;
      double f=val*pct[m]; cash-=val+f; fees+=f; Pos*q=&p[np++]; q->m=m;q->i0=t;q->d=(int)dir[m];q->u=val/x;q->e=x;q->at=at;q->st=x-q->d*k*at;q->hi=x;q->last=x;q->cost=val; } }
  sum[0]=fees;sum[1]=inv/(to-from); free(cd); return n; }
