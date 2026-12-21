# Market Radar

Persönliche Marktübersicht für Krypto und Gold: Trading-Score, Indikatoren über mehrere Zeitrahmen,
Fear & Greed, US-Wirtschaftskalender, Nachrichten und Trade-Planer.

Kein Trading-Bot und keine Anlageberatung – die App hilft bei der Entscheidung, die du selbst triffst.

- Läuft komplett im Browser, ohne API-Schlüssel und ohne Konto bei einer Börse.
- Datenquellen: Binance (öffentliche Marktdaten), alternative.me, CoinGecko, RSS-Feeds über rss2json.
- Persönliche Einstellungen (Watchlist, Positionen, Konto im Trade-Planer) bleiben im Browser des jeweiligen Geräts.
- 

## Aufbau
- `index.html` – Oberfläche der App
- `logic.js` – Rechenlogik: Indikatoren, Score, Entscheidungen, Signal-Protokoll und Backtest
- `tests/test_logic.js` – Tests der Rechenlogik (`node tests/test_logic.js .`)
