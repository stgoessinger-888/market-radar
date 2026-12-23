# Test des Chancen-Topfs

Tageskurse aus öffentlichen Projekten auf GitHub, nur als Daten gelesen: `yiningirisli/lastproject`, `telaaron/DiamondHamster`, `alanhwu/banjo-crypto`, `zzonge0730/CSE304_Project` (alle Binance), `HuaLiuLiuHuaHua/quantitative_framework` (Bybit), `Shenhan01-sys/Fabius` und `mokka86coffee/sleeping_alts_screener_final` (Herbst 2026). Zusammen gibt das fast alle Dollar-Paare von Binance seit August 2017, auch die inzwischen gestrichenen. Marktwerte für die Rangliste: `coinmetrics/data`.

Reihenfolge (Pfade stehen oben in den Skripten): `load.py` Marktwerte, `merge.py` Kurse zusammenführen, `clean.py` Hebel-Token, Stablecoins, Memes, Fan-Token und Aktien-Token entfernen und Zusammenlegungen ausgleichen, `eng.py` und `sim.py` Rechenkern, `grid.py` 960 Varianten der einfachen Rangliste, `brk.py` Ausbruchsregel, `combo.py` und `final.py` Regel zusammen mit der Rotation, `deckel.py` Obergrenzen, `zahlen.py` Endzahlen, `saison.py` Altcoin-Saison. `expo.js` holt die Werte der Rotation, `export_js.py` schreibt `alt.json` für `bt.js`, das mit den echten Funktionen aus `logic.js` rechnet.

Lücken: Bis Oktober 2026 sind alle Coins dabei, danach nur 16 große. Coins, die nach 2024 neu kamen und vor Juli 2026 wieder verschwanden, fehlen.
