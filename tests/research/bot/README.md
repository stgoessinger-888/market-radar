# Test des Trading-Bots

Frage: Welcher Markt läuft nach echten Gebühren am besten, wenn man klein anfängt, und mit welcher Regel?

## Kurse
Nur als Daten gelesen, alles öffentliche Projekte auf GitHub: `alm0421/alm0421` (Fonds auf Gold, Silber, Öl, Gas, Kupfer, Platin, Palladium, Getreide, Zucker und Aktien-Indizes, Tageskurse bis 21.12.2026), `yanniedog/binance-historical-OHLCV-data` (15-Minuten-Kerzen von 6 großen Coins, 2020 bis Januar 2026), `nxbodyevzncvre/xaualgotrade` (Gold, 1 Stunde), `pong0401/dual-momentum-dashboard` (Einzelaktien mit der jeweils gültigen Liste des S&P 500). Die Coins kommen aus dem Test des Chancen-Topfs (`../alt`), auch später abgestürzte wie LUNA.

## Dateien (Pfade stehen oben in den Skripten)
- `data.py`, `groups.py` bringen alle Märkte auf ein Format, `lib.py` rechnet die Regeln, `sim.c` das Konto mit Gebühren (`gcc -O3 -march=native -shared -fPIC -o sim.so sim.c -lm`, ebenso `grid.c` und `short.c`).
- `t1.py`, `t2.py`, `uni.py`: 9 einfache Regeln in allen Märkten. `t3.py`: 15 Minuten, 1 Stunde, 4 Stunden, 1 Tag. `t4.py`: Grid-Bot. `sh.py`: Short.
- `gold.py`, `goldcal.py`, `goldbot.py`, `sleeves.py`: Gold und Aktien allein und als Baustein.
- `sweep.py`, `robust.py`, `upd.py`: andere Zahlen für Ausbruch und Stop, spätere Ausführung, andere Coin-Listen. `small.py`, `small2.py`: kleine Beträge, feste Gebühr je Auftrag. `final1.py`: Zusammenfassung je Markt.
- `export_js.py` schreibt `bot.json`. `bt.js` rechnet damit die Regel mit den echten Funktionen aus `logic.js` (`node bt.js bot.json`), `chart.js` die Kurve für die App, `cmp.js` vergleicht einzelne Trades mit der Python-Fassung.

## Fallen
- Der Bitcoin-Filter war zuerst um 16 fehlende Tage verschoben und schaute damit in die Zukunft (6.067 statt 5.089 $). Darum rechnet `btcRegime` jetzt mit dem Datum, nicht mit der Position.
- Mit der heutigen Coin-Liste sieht jede Regel zu gut aus, weil die Verlierer von damals fehlen. Darum zählt hier je Woche die Liste von damals.
- Fonds haben eigene laufende Kosten und handeln nur an Börsentagen. Für den Bot wurden Gold und Aktien auf 7 Tage umgerechnet.
