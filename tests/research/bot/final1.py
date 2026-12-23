from sweep import *
W1=dict(risk=.01,cap=.25,maxpos=5); W2=dict(risk=.02,cap=.33,maxpos=5); W0=dict(risk=.005,cap=.25,maxpos=5)
bl=[coinblk(10,B55),etfblk(['GLD'],B55)]
btc=co['C'][co['ix']['BTC']]
for lab,w in (('Vorsichtig 0,5 %',W0),('Ausgewogen 1 %',W1),('Mutig 2 %',W2)):
    eq,tr,s,T=go(bl,'2019-01-01',**w); S=pd.Series(eq,T); r=S/S.shift(365)-1; r=r.dropna(); q=S.resample('ME').last().pct_change().dropna()
    u=S/S.cummax()-1; und=(u<0); g=(und!=und.shift()).cumsum(); L=und.groupby(g).sum().max()
    print(lab,fmt(eq,tr,s,T),'\n   Jahre',yr(eq,T),f"\n   12-Monats-Fenster im Plus {(r>0).mean()*100:.0f}%, schlechtestes {r.min()*100:.0f}%, Median {r.median()*100:.0f}%, bestes {r.max()*100:.0f}% | Monate im Plus {(q>0).mean()*100:.0f}%, unveraendert {(q.abs()<1e-9).mean()*100:.0f}% | laengste Zeit unter dem Hoch {int(L)} Tage | letzte 12 Monate {(S.iloc[-1]/S.iloc[-366]-1)*100:.1f}%, seit 1.1.2026 {(S.iloc[-1]/S[:'2025-12-31'].iloc[-1]-1)*100:.1f}%")
    tr['usd']=tr.cost*tr.ret; tot=tr.usd.sum(); z=tr.sort_values('R',ascending=False)
    print('   Anteil der besten 5 / 10 Trades am Gewinn: %.0f%% / %.0f%% von %d Trades'%(z.usd.head(5).sum()/tot*100,z.usd.head(10).sum()/tot*100,len(tr)))
    # ohne Umsetzung der besten 5 Trades: neu rechnen, Einstieg geloescht
# Bootstrap: Reihenfolge der Trades zufaellig, 1 Jahr = 23 Trades, 1 % Risiko
eq,tr,s,T=go(bl,'2019-01-01',**W1); Rn=(tr.ret*tr.cost/np.array([eq[int(i)-int(np.searchsorted(TC,T[0]))] for i in tr.i])).to_numpy(); rng=np.random.default_rng(1); B=np.prod(1+rng.choice(Rn,(20000,23)),axis=1)-1; print('Zufallsziehung 23 Trades: im Plus %.0f%%, 10%%-Wert %.0f%%, Median %.0f%%, 90%%-Wert %.0f%%'%((B>0).mean()*100,np.quantile(B,.1)*100,np.median(B)*100,np.quantile(B,.9)*100))
B=np.prod(1+rng.choice(Rn,(20000,6)),axis=1)-1; print('nach 6 Trades (3 Monate) im Plus %.0f%%'%((B>0).mean()*100)); B=np.prod(1+rng.choice(Rn,(20000,20)),axis=1)-1; print('nach 20 Trades im Plus %.0f%%'%((B>0).mean()*100))
# Tabelle je Markt: gleicher Bot, gleiche Groesse / voll investiert
print('\n# je Markt ab 2019 | ab 2022: Bot-Regel mit Bot-Groesse (1 % Risiko, max 25 %), dann Plaetze voll (5x20 % bzw. 100 % bei nur einem Wert)')
def spblk(rule): use=np.where(sp['mem'][:,-2100:].any(1))[0]; return blk(sp,use,(sp['mem']&spup[None,:])[use],rule),[sp['K'][j] for j in use]
MK={'Coins 1-10':(lambda r:coinblk(10,r),.005,5),'Coins 11-40':(lambda r:coinblk(40,r,10),.006,5),'Coins 41-150':(lambda r:coinblk(150,r,40),.009,5),'US-Einzelaktien':(spblk,.005,5),'Aktien-Index':(lambda r:etfblk(['SPY','QQQ','IWM','FEZ','EWG'],r),.005,5),'Gold':(lambda r:etfblk(['GLD'],r),.005,1),'Silber':(lambda r:etfblk(['SLV'],r),.005,1),'Platin/Pall./Kupfer':(lambda r:etfblk(['PPLT','PALL','CPER'],r),.005,3),'Oel und Gas':(lambda r:etfblk(['USO','BNO','UNG','UGA'],r),.005,4),'Weizen, Mais, Soja, Zucker':(lambda r:etfblk(['DBA','CORN','WEAT','SOYB','CANE'],r),.005,5)}
import json; OUT={}
for nm,(fb,pct,sl) in MK.items():
    o=[]; blk0=fb(B55)
    for frm in ('2019-01-01','2022-01-01'):
        eq,tr,s,T=go([blk0],frm,pct=pct,**W1); o.append(f"{eq[-1]:6.0f} ({(1-eq/np.maximum.accumulate(eq)).max()*100:2.0f}%)")
        eq2,tr2,s2,T2=go([blk0],frm,pct=pct,mode=1,cap=.98 if sl==1 else 1/sl,maxpos=sl); o.append(f"voll {eq2[-1]:6.0f} ({(1-eq2/np.maximum.accumulate(eq2)).max()*100:2.0f}%)")
        if frm[:4]=='2019': OUT[nm]=dict(bot=eq[-1],dd=(1-eq/np.maximum.accumulate(eq)).max(),voll=eq2[-1],vdd=(1-eq2/np.maximum.accumulate(eq2)).max(),nt=len(tr2)/7.97,fee=s2['fees'])
    pos=[0,0]
    for fam,p,kk in FAM[:9]:
        b2=fb((fam,p,kk)); mh=0 if fam in('brk','ma','mom') else 10
        for h,frm in enumerate(('2019-01-01','2022-01-01')):
            eq,tr,s,T=go([b2],frm,pct=pct,k=float(kk),mode=1,cap=.98 if sl==1 else 1/sl,maxpos=sl,maxhold=mh,trail=1); pos[h]+=eq[-1]>1000
    OUT[nm]['pos']=[int(x) for x in pos]; print(f"{nm:28s}",' | '.join(o),f'| Regeln im Plus: {pos[0]} von 9 / {pos[1]} von 9')
json.dump(OUT,open('/tmp/bot/out/maerkte.json','w'))
