from lib import *
import sys
def tab(W,th,cd,y0=2017,ds=(2,5,10,15,30,60)):
    mx=roll(C,W); e=events(C/mx-1,th,cd,y0); e=e[e+61<N]
    print(f"Hoch der letzten {W//60}h, {th:.0%}, Pause {cd//60}h, ab {y0}: n={len(e)} {pd.Series(yr[e]).value_counts().sort_index().to_dict()}")
    for d in ds:
        x=e+d; print(f"   nach {d:2d} Min: 1h {st(fwd(x,60))} 1T {st(fwd(x,1440))} 3T {st(fwd(x,4320))} 7T {st(fwd(x,10080))} 30T {st(fwd(x,43200))} 90T {st(fwd(x,129600))}")
    return e
for W in (240,720,1440):
    for th in (.10,.12,.15,.20): tab(W,th,2880)
print('--- ab 2021')
for th in (.10,.12,.15): tab(1440,th,2880,2021)
