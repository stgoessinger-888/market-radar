import pickle,numpy as np,datetime as dt,re
d=pickle.load(open('/tmp/research/alt/px.pkl','rb'));K,O,H,L,C,Q,D0,N=d['K'],d['O'],d['H'],d['L'],d['C'],d['Q'],d['D0'],d['N']
ix={k:j for j,k in enumerate(K)}
di=lambda s:(dt.date.fromisoformat(s)-D0).days
# Zusammenlegungen (1:n) rückwärts anpassen
for k,day,f in [('BNX','2023-02-22',1/100),('COCOS','2021-01-23',1000),('DREP','2021-04-02',100),('QUICK','2023-07-21',1/1000),('STRAX','2024-03-28',1/10),('SUN','2021-06-18',1/1000),('VIDT','2022-11-09',1/10)]:
    j=ix[k];i=di(day)
    for X in (O,H,L,C): X[j,:i]*=f
STABLE=set('USDC BUSD TUSD USDP PAX USDS USDSB FDUSD DAI USTC UST SUSD USDE USD1 XUSD AEUR EURI EUR GBP AUD BFUSD RWUSD RLUSD KGST U BKRW TRY'.split())
WRAP=set('WBTC WBETH BETH BNSOL PAXG XAUT BTCST'.split())
MEME=set('DOGE SHIB PEPE FLOKI BONK WIF BOME MEME 1000SATS 1000CAT 1000CHEEMS 1MBABYDOGE NEIRO TURBO PNUT ACT PENGU TRUMP MUBARAK BROCCOLI714 TST TUT BANANAS31 DOGS HMSTR CATI PEOPLE GIGGLE MARSCOIN PUMP ANIME SLERF WLFI HOLO'.split())|{k for k in K if any(ord(c)>127 for c in k)}
FAN=set('ACM ASR ATM BAR CITY JUV LAZIO OG PORTO PSG SANTOS ALPINE CHZ'.split())
LEV={k for k in K if re.search(r'(UP|DOWN|BULL|BEAR)$',k) and (re.sub(r'(UP|DOWN|BULL|BEAR)$','',k) in ix or k in('BULL','BEAR'))}
first={k:np.where(np.isfinite(C[j]))[0][0] for k,j in ix.items()}
STK={k for k in K if k.endswith('B') and first[k]>=di('2026-05-01')}
print('Hebel',sorted(LEV)[:8],len(LEV),'Aktien',len(STK),sorted(STK)[:6])
EX=STABLE|WRAP|MEME|FAN|LEV|STK
# Segmente trennen (Lücke > 10 Tage) und LUNA alt/neu
names=[];rows=[]
for k in K:
    if k in EX: continue
    j=ix[k]; f=np.where(np.isfinite(C[j]))[0]; cuts=[0]+[a+1 for a in range(len(f)-1) if f[a+1]-f[a]>10]+[len(f)]
    for s in range(len(cuts)-1):
        seg=f[cuts[s]:cuts[s+1]]
        if len(seg)<30: continue
        names.append(k if s==len(cuts)-2 else f'{k}~{s}'); rows.append((j,seg[0],seg[-1]))
M=len(names); X={n:np.full((M,N),np.nan) for n in 'OHLCQ'}
for m,(j,a,b) in enumerate(rows):
    for n,A in zip('OHLCQ',(O,H,L,C,Q)):
        v=A[j,a:b+1].copy()
        # kleine Lücken füllen
        if n=='Q': v=np.where(np.isfinite(v),v,0)
        else:
            for t in range(1,len(v)):
                if not v[t]==v[t]: v[t]=C[j,a+t-1] if C[j,a+t-1]==C[j,a+t-1] else v[t-1]
        X[n][m,a:b+1]=v
end=np.array([b for _,_,b in rows]); start=np.array([a for _,a,_ in rows])
pickle.dump(dict(K=names,**X,start=start,end=end,D0=D0,N=N),open('/tmp/research/alt/clean.pkl','wb'))
print(M,'Reihen');print([n for n in names if '~' in n])
