"""Ist der Montag der beste Tag zum Nachkaufen? Bitcoin um 8 Uhr Wiener Zeit, jeder Wochentag gegen den Schnitt der 7 Tage rundherum.
Start in tests/research: python3 montag.py (braucht pandas und data/btc_1h.csv)"""
import numpy as np, pandas as pd
TAG = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
h = pd.read_csv('data/btc_1h.csv', header=None, usecols=[0, 1], names=['t', 'o']); h.index = pd.to_datetime(h.t, unit='s', utc=True).dt.tz_convert('Europe/Vienna')
x = h[h.index.hour == 8].o; x.index = x.index.tz_localize(None).normalize(); d = x[~x.index.duplicated()].asfreq('D').ffill()
def zeile(p, name):
    """Abstand zum gleitenden Schnitt (3 Tage davor, 3 danach) in %. So spielt der Trend keine Rolle"""
    l = np.log(p); s = ((l - l.rolling(7, center=True).mean()) * 100).dropna(); g = s.groupby(s.index.dayofweek); m = g.mean(); t = m[0] / (g.std()[0] / np.sqrt(g.count()[0]))
    print(f'{name:12s}', ' '.join(f'{TAG[i]} {m[i]:+.2f}' for i in range(7)), f'| Montag t = {t:.1f} | günstigster Tag {TAG[int(m.idxmin())]} | {int(g.count()[0])} Wochen'); return TAG[int(m.idxmin())]
for a in ('2012', '2017', '2020', '2022', '2024'): zeile(d[a:], f'seit {a}')
best = [zeile(d[str(y)], str(y)) for y in range(2013, d.index[-1].year + 1)]; print('Montag war der günstigste Tag in', best.count('Mo'), 'von', len(best), 'Jahren')
for a in ('2017', '2020', '2022'):
    C = np.array([(100 / d[a:][d[a:].index.dayofweek == i][:len(d[a:]) // 7]).sum() for i in range(7)]); print(f'Jede Woche 100 $ seit {a}, Bitcoin am Ende gegen den Schnitt aller Wochentage:', ' '.join(f'{TAG[i]} {(C[i] / C.mean() - 1) * 100:+.2f} %' for i in range(7)))
