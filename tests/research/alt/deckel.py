from final import *
ln('ohne Deckel',av())
for c in (.04,.05,.06,.08,.10,.15): ln(f'je Coin max {c*100:.0f} %',av(capc=c))
for c in (.15,.20,.25,.30): ln(f'Topf max {c*100:.0f} %',av(capp=c))
ln('Coin 10 % + Topf 25 %',av(capc=.10,capp=.25)); ln('Coin 6 % + Topf 20 %',av(capc=.06,capp=.20))
o=fin(capc=.10); print('Kürzungen Sonntag',len(o['cuts']),[day(i) for i in o['cuts']][:20]); print(years(o['eq'],o['a']),st(o['eq']))
for lv,s_,c in (('low',.01,.05),('mid',.02,.10),('high',.03,.15)): ln(f'{lv} je {s_*100:.0f} %, max {c*100:.0f} %',av(lv=lv,share=s_,capc=c))
