# Gleiche Regeln auf 15 Min., 1 Std., 4 Std., 1 Tag: Wie viel bleibt je Trade, und welche Gebuehr haelt das aus?
from groups import *
Y='/tmp/dl/gh/yanniedog__binance-historical-OHLCV-data/'
def rd(f,col='timestamp'):
    d=pd.read_csv(f); d.columns=[c.lower() for c in d.columns]; c0=d.columns[0]; d[c0]=pd.to_datetime(d[c0],utc=True,format='mixed').dt.tz_localize(None); d=d.set_index(c0)[['open','high','low','close']].astype(float); return d[~d.index.duplicated()].sort_index()
def rs(d,f): return d.resample(f).agg({'open':'first','high':'max','low':'min','close':'last'}).dropna()
def mk(d): 
    G=dict(O=d.open.to_numpy()[None,:],H=d.high.to_numpy()[None,:],L=d.low.to_numpy()[None,:],C=d.close.to_numpy()[None,:],T=d.index); return prep(G)
if __name__=='__main__':
    src={s:rd(Y+s+'USDT_15m.csv') for s in ('BTC','ETH','BNB','XRP','LTC','TRX')}
    g=pd.read_csv('/tmp/bot/gh/nxbodyevzncvre__xaualgotrade/data/raw/XAUUSD_H1_dukascopy.csv',nrows=3); print(list(g.columns))
    src['Gold']=rd('/tmp/bot/gh/nxbodyevzncvre__xaualgotrade/data/raw/XAUUSD_H1_dukascopy.csv')
    TF=[('15min','15 Min.'),('1h','1 Std.'),('4h','4 Std.'),('1D','1 Tag')]
    F=[('brk',(20,10),3,0),('brk',(55,20),3,0),('rsi2',10,0,10),('bb',2.0,0,10)]; NM={'brk':'Ausbruch','rsi2':'RSI2-Dip','bb':'Bollinger-Dip'}
    out=[]
    for grp,assets in (('6 große Coins',('BTC','ETH','BNB','XRP','LTC','TRX')),('Gold',('Gold',))):
        for tf,tn in TF:
            if grp=='Gold' and tf=='15min': continue
            for fam,p,k,mh in F:
                A=[];ends=[]
                for s in assets:
                    G=mk(rs(src[s],tf)); a=np.searchsorted(G['T'],pd.Timestamp('2020-01-01')); b=len(G['T']); a=max(a,210)
                    en,ex=sig(G,fam,p); t=trades(G['C'],G['X'],en,ex,G['V'],a,b,k=k,trail=1,maxhold=mh); t['s']=s; t['yrs']=(G['T'][-1]-G['T'][a]).days/365.25; A.append(t)
                t=pd.concat(A); g=t.x/t.e-1; y=t.groupby('s').yrs.first().mean(); n=len(t)/len(assets)/y
                # Endwert je Wert bei Gebuehr f je Seite, Mittel (Median) ueber die Werte
                def end(f): return np.median([1000*np.prod((1+gg.x/gg.e-1)*(1-f)/(1+f)) for _,gg in t.groupby('s')])
                be=((g.mean()+1)**.5-1)*100
                out.append((grp,tn,NM[fam],str(p),n,g.mean()*100,(g>0).mean()*100,be,end(0),end(.0005),end(.001),end(.004),end(.008)))
    d=pd.DataFrame(out,columns=['Markt','Kerze','Regel','p','Trades/J','Schnitt %','Treffer','Gebuehr max je Seite %','0','0,05','0,1','0,4','0,8']); pd.set_option('display.width',220); print(d.round(2).to_string())
    d.to_csv('/tmp/bot/out/t3.csv')
