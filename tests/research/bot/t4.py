from t3 import *
import ctypes
G_=ctypes.CDLL('/tmp/bot/src/grid.so'); DD=np.ctypeslib.ndpointer(np.float64,flags='C'); G_.grid.restype=ctypes.c_double; G_.grid.argtypes=[ctypes.c_int,DD,DD,DD,DD]+[ctypes.c_double]*4+[ctypes.c_int,DD,DD]
def grid(d,R,sp,fee,stop):
    o,h,l,c=[np.ascontiguousarray(d[k].to_numpy()) for k in ('open','high','low','close')]; eq=np.zeros(len(d)); st=np.zeros(4); G_.grid(len(d),o,h,l,c,1000.,R,sp,fee,stop,eq,st); pk=np.maximum.accumulate(eq); return eq[-1],(1-eq/pk).max()*100,st
if __name__=='__main__':
    src={s:rd(Y+s+'USDT_15m.csv')['2020':] for s in ('BTC','ETH','XRP')}; src['Gold']=rd('/tmp/bot/gh/nxbodyevzncvre__xaualgotrade/data/raw/XAUUSD_H1_dukascopy.csv')
    for s,d in src.items():
        c=d.close; print(f"\n## {s} {d.index[0].date()}–{d.index[-1].date()} halten: 1000 -> {1000*c.iloc[-1]/c.iloc[0]:.0f}, Rueckgang {(1-c/c.cummax()).max()*100:.0f}%")
        for R in ((.1,.2,.4) if s!='Gold' else (.05,.1,.2)):
            for sp in ((.01,.02,.04) if s!='Gold' else (.005,.01,.02)):
                r=[]
                for stop in (0,1):
                    for fee in (.001,.004,.008):
                        e,dd,st=grid(d,R,sp,fee,stop); r.append(f"{e:6.0f} ({dd:2.0f}%)")
                y=(d.index[-1]-d.index[0]).days/365.25
                print(f"Bereich ±{R*100:.0f}% Abstand {sp*100:.1f}% | halten bei Absturz: Geb. 0,1/0,4/0,8: {' '.join(r[:3])} | mit Stop: {' '.join(r[3:])} | Orders/J {st[1]/y:.0f}")
