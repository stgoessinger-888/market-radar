from groups import *
R=load(); co=R['coins']; et=R['etf']; sp=R['sp']
FAM=[('brk',(20,10),3),('brk',(55,20),3),('brk',(100,50),3),('ma',50,0),('ma',100,0),('ma',200,0),('mom',90,0),('rsi2',10,0),('red3',0,0),('bb',2.0,0),('rsi14',30,0)]
NM={'brk':'Ausbruch','ma':'Linie','mom':'Schwung','rsi2':'RSI2-Dip','red3':'3 rote Tage','bb':'Bollinger-Dip','rsi14':'RSI14<'}
ei={k:j for j,k in enumerate(et['K'])}

sys.path.append('/tmp/research/alt'); import eng; btcup=eng.B>eng.BT[200]
spy=sp['spy'][None,:]; spup=(spy>sma(spy,200))[0]
GR={'Coins 1-10':('coins',(co['rank']<10)&btcup[None,:]),'Coins 11-40':('coins',(co['rank']>=10)&(co['rank']<40)&btcup[None,:]),'Coins 41-150':('coins',(co['rank']>=40)&(co['rank']<150)&btcup[None,:]),
 'US-Einzelaktien':('sp',sp['mem']&spup[None,:])}
def rows(l):
    m=np.zeros((len(et['K']),et['C'].shape[1]),bool); m[[ei[x] for x in l]]=True; return ('etf',m)
GR.update({'Aktien-Index (SPY,QQQ,IWM,FEZ,EWG)':rows(['SPY','QQQ','IWM','FEZ','EWG']),'Gold':rows(['GLD']),'Silber':rows(['SLV']),'Platin/Palladium/Kupfer':rows(['PPLT','PALL','CPER']),'Oel/Gas':rows(['USO','BNO','UNG','UGA']),'Agrar':rows(['DBA','CORN','WEAT','SOYB','CANE'])})
def line(t,T,yrs,nass):
    if len(t)==0: return '      -'
    g=(t.x/t.e-1)*100; be=(np.sqrt(t.x/t.e).pipe(lambda z:(z-1)/(z+1)))  # nur zur Info
    return f"n={len(t):5d} Treffer {(g>0).mean()*100:3.0f}% Schnitt {g.mean():6.2f}% Median {g.median():6.2f}% Tage {(t.j-t.i).mean():5.1f}"
if __name__=='__main__':
    for g,(k,mask) in GR.items():
        G=R[k]; T=G['T']; print('\n##',g)
        cut=np.searchsorted(T,pd.Timestamp('2022-01-01')); a=max(250,np.searchsorted(T,pd.Timestamp('2018-01-01')) if k=='coins' else np.searchsorted(T,pd.Timestamp('2007-01-01')))
        for fam,p,kk in FAM:
            en,ex=sig(G,fam,p); en=en&mask
            t=trades(G['C'],G['X'],en,ex,G['V'],a,len(T),k=kk,trail=1,maxhold=0 if fam in('brk','ma','mom') else 10)
            print(f"{NM[fam]+' '+str(p):22s} vor 2022: {line(t[t.i<cut],T,1,1)} | ab 2022: {line(t[t.i>=cut],T,1,1)}")
