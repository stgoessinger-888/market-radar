// Minutenkurse in lückenloses Raster schreiben (fehlende Minuten = letzter Kurs)
#include <stdio.h>
#include <stdlib.h>
int main(){ long cap=9000000,n=0; int*T=malloc(4*cap); float*A[5]; for(int i=0;i<5;i++)A[i]=malloc(4*cap); char b[256]; long last=0; double pc=0;
 while(fgets(b,256,stdin)){ if(b[0]<'0'||b[0]>'9')continue; char*p; long t=(long)strtod(b,&p); if(*p!=',')continue; double x[5]; for(int i=0;i<5;i++)x[i]=strtod(p+1,&p); if(t<=last||!(x[3]>0))continue; t-=t%60;
  if(last)for(long q=last+60;q<t&&n<cap;q+=60){T[n]=q;A[0][n]=A[1][n]=A[2][n]=A[3][n]=pc;A[4][n]=0;n++;}
  T[n]=t; for(int i=0;i<5;i++)A[i][n]=x[i]; pc=x[3]; last=t; n++; }
 fwrite(&n,8,1,stdout); fwrite(T,4,n,stdout); for(int i=0;i<5;i++)fwrite(A[i],4,n,stdout); fprintf(stderr,"%ld Minuten, bis %ld\n",n,last); }
