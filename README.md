# Market Radar

Persönliches Cockpit für Geld und Märkte: Die App sagt jeden Tag, was zu tun ist, und ein kleiner Server schickt es per Telegram. Bedient wird sie über fünf Bereiche unten am Bildschirm. Jeder Bereich außer „Heute“ beginnt mit einer Liste seiner Seiten und einem Satz zum Stand:

| Bereich | Seiten |
|---|---|
| **Heute** | Eine Ampel mit Worten (Achtung, Warten, Kaufen) und darunter nur, was zu tun ist, ein Schritt nach dem anderen. Darunter die Märkte in drei Zeilen |
| **Märkte** | Krypto, Gold und die stärksten Aktien mit Verlauf und 200-Tage-Linie, dazu Signale, Ausblick und Nachrichten, Kurs-Alarme |
| **Geld** | Portfolio, Nachkaufen, Aufteilung, Rotation, Crash-Plan, Zinsen, Haushalt |
| **Trades** | Offene Trades, Tagebuch, Bot |
| **Mehr** | „Einmal einrichten“, Aufgaben, OKX und Ledger, Sicherung, Einstellungen; in der Ansicht „Profi“ auch Trading-Score, Umfeld, Protokoll, Backtest, Strategie-Labor |

Keine Anlageberatung. Der Trading-Bot handelt nur mit Spielgeld, echte Aufträge gibt nichts in diesem Projekt auf. Die Entscheidung triffst du selbst.

- Die App läuft im Browser, ohne Anmeldung. Mit dem eigenen Server kommen Telegram, Abgleich zwischen Geräten, Alarme, Bot und Sicherung dazu.
- Persönliche Einstellungen bleiben im Browser des jeweiligen Geräts und, falls verbunden, auf dem eigenen Server. In diesem öffentlichen Projekt steht nichts davon.

## Datenquellen
- **Kurse:** Binance (App), Kraken und Coinbase (Server), OKX (Öl-Kontrakt), CoinGecko, Coin Metrics Community API (MVRV, Miner-Einnahmen).
- **Wirtschaft (Server):** 10-Jahres-Zinsen vom US-Finanzministerium, Leitzins von der Notenbank von New York, Inflation vom US-Arbeitsministerium (Schnittstelle, sonst Pressemeldung), Dollar-Index aus den Wechselkursen von Kraken berechnet, S&P 500 und Nasdaq 100 von Kraken. FRED wird zuerst gefragt, antwortet Cloudflare aber meist nicht (HTTP 520). Dann kommen beide Börsen bei jedem Abruf neu von Kraken. Veraltete Werte werden weggelassen statt gezeigt.
- **Stimmung und Nachrichten:** alternative.me, RSS-Feeds über rss2json.
- **Zinsangebote:** feste Liste in `logic.js` (`ZINS`) mit Datum, alle paar Monate von Hand erneuern.

## Regeln
- **Kaufzone (Spot):** sechs Boden-Signale für Bitcoin (AHR999 < 0,45, MVRV < 1, Puell < 0,5, Mayer < 0,8, höchstens 10 % über der 200-Wochen-Linie, Wochen-RSI < 35), gekauft wird ab drei, höchstens einmal pro Woche. Altcoins: drei Kurs-Signale, ab zwei. Überhitzt ab zwei Hoch-Signalen: 10 % Teilgewinn, höchstens einmal pro Woche.
- **Ampel der Startseite** (`MR.ampelHeute`): Rot = zuerst etwas sichern (Trade ohne Stop, Flash Crash, überhitzter Markt), Grün = heute nachkaufen, Gelb = warten. App und Telegram füllen dieselbe Liste (`MR.todayList`).
- **Wochenziel** (`MR.wochenziel`): ein Nachkauf pro Kalenderwoche, solange es günstig ist. Die Woche beginnt am Montag, verpasst man ihn, bleibt der Kauf bis Sonntag offen. Ohne eigenen Monatsbetrag (`spot.amt` = 0) sagt die App nur Ja oder Nein und trägt nichts ins Portfolio ein. Mit eigenem Betrag nennt sie Summen und bucht den Kauf.
- **Trading-Bot (Spielgeld):** nur Long, kein Hebel, drei Bausteine. Coins: die 10 größten nach Marktwert und Umsatz (Liste in `logic.js`, `TRADE`, alle paar Monate erneuern). Kauf, wenn der Tag über dem höchsten Schluss der 55 Tage davor und über der 200-Tage-Linie schließt und Bitcoin über seiner 200-Tage-Linie liegt. Risiko 0,5, 1 oder 2 % je Trade, höchstens 25 % (Mutig 33 %) je Coin, höchstens 5 gleichzeitig. Stop 3× ATR, wandert mit dem höchsten Schluss, Verkauf auch unter dem tiefsten Schluss der 20 Tage davor. Gold und Aktien (S&P 500): Montag mit dem Wochenschluss, über der 200-Tage-Linie je 25 % (Vorsichtig 15 %) des Kontos, darunter verkauft. Abgezogen werden je Kauf und Verkauf die eingestellte Gebühr (Standard 0,4 %) und 0,1 % Kursunterschied. Geprüft wird kurz nach 1 Uhr (Wien), Stand mit `/bot`. Erst nach 90 Tagen, 10 beendeten Trades, Gewinn nach Gebühren und einem Rückgang wie im Test ist die Regel in der App als bestätigt markiert.
- **Plan für das ganze Geld:** fünf Töpfe (Langfristig, Rotation, Trading, Crash-Kasse, Bargeld) mit festen Anteilen: Vorsichtig 10/35/15/10/30, Ausgewogen 25/35/15/10/15, Mutig 45/30/15/5/5 %. Neues Geld füllt zuerst den Topf, der am weitesten zurückliegt, ausgeglichen wird einmal im Jahr. Je Trade höchstens 2 % vom Trading-Konto.
- **Trade-Tagebuch:** Jeder beendete Trade wird mit Ergebnis nach Gebühren, R-Vielfachem, Grund und Notiz abgelegt. Sonntags kommt der Wochenrückblick: was gut war, was Geld gekostet hat, ob Regeln gebrochen wurden.
- **Haushalt:** Haushaltsgeld pro Monat, Ausgaben und Einnahmen nach Kategorie, feste Buchungen, Sparziel. Der erste Monat zählt anteilig ab dem Starttag.
- **Aufgaben:** einmalig oder wiederkehrend, mit Datum. Fällige stehen im Daily Update mit einem Knopf zum Abhaken.
- **Echtes Geld für den Bot:** gesperrt. Voraussetzung sind 90 Tage Laufzeit, 10 abgeschlossene Trades, ein Plus nach Gebühren und ein kleiner größter Rückgang (`botReady`). Sind alle vier Punkte erfüllt, kommt eine Telegram-Nachricht. Code für echte Aufträge gibt es nicht.
- **Märkte** (`MR.maerkte`): App und Telegram füllen dieselbe Übersicht. Krypto zählt nach der Kaufzone von Bitcoin, Gold nach seiner 200-Tage-Linie (unter 1 % Abstand: „auf der Kippe“), bei den Aktien die drei mit dem größten Gewinn in 3 Monaten, die über ihrer 200-Tage-Linie liegen (`AKTIEN`, `aktieStat`, einmal am Tag).
- **Wörter:** „Kaufen“ und „Warten“ sagt nur die Kaufzone. Die Indikatoren sagen, wohin der Trend zeigt (aufwärts, seitwärts, abwärts), damit sich zwei Anzeigen nicht widersprechen.
- **Ausblenden** (`TEILE`, Einstellung `aus`): Rotation, Bot, Crash-Plan, Aufteilung, Zinsen, Haushalt, Aufgaben und Tagebuch lassen sich abschalten. Sie fehlen dann in App, Tagesliste und Telegram, die Eingaben bleiben gespeichert, Befehle antworten weiter.
- **Daily Update:** jeden Tag (Standard 7 Uhr Wien) per Telegram. Zuerst, was zu tun ist, dann die Märkte: Krypto (Kaufzone von Bitcoin), Gold (200-Tage-Linie) und die drei stärksten von neun großen Aktien (Gewinn in 3 Monaten, nur über der 200-Tage-Linie, Kurse der Token bei Kraken). 🆕 heißt: seit gestern geändert. Einzelheiten sind eingeklappt.
- **Abend-Update:** jeden Tag (Standard 21 Uhr Wien) per Telegram: oben offene Trades und was ansteht, der Rest zum Aufklappen: Check der offenen Trades, Ausblick bis zum nächsten Abend, Termine, Regeln, Nachrichten und die Kontrolle der letzten Prognose. Mit `/ausblick` kommt es sofort.
- **Ausblick:** Bereich, in dem der Kurs mit rund 80 % Wahrscheinlichkeit bleibt (nächste 24 Stunden und 7 Tage), aus den Tagesspannen der letzten 1, 5, 22 und 90 Tage und dem Wochentag. Kein Kursziel, weil sich die Richtung des nächsten Tages nicht vorhersagen ließ.
- **Trade-Check:** Stop oder Ziel erreicht, Stop fehlt, Stop nachziehen (ab +1 R knapp hinter Hoch oder Tief der letzten 3 Tage, nie lockerer), Trend gebrochen, Risikomeldung, Gegenwind bei den Indikatoren. Sonst: laufen lassen. Erreicht der Kurs zwischendurch Stop oder Ziel, kommt innerhalb von 15 Minuten eine Telegram-Nachricht.
- **Flash-Crash-Wache:** Der Server prüft jede Minute. Bezug ist der Kurs vom Abend (21 Uhr Wien), neu gesetzt nur bei mehr als 5 % Abstand. Vorwarnung bei −10 %, Kaufkurse bei −15, −20 und −25 % für je ein Drittel der Crash-Kasse, bei Ethereum, Solana und XRP entsprechend tiefer (Faktor 1,3 / 1,6 / 1,4). Eine zweite Börse muss den Absturz bestätigen. Fällt nur ein Altcoin, kommt eine Warnung statt eines Kaufs. In der Kaufzone behalten, sonst nach 3 Tagen verkaufen. Mit `/crash` kommen die Kaufkurse sofort.
- **Geld-Rotation:** eigener Topf für Bitcoin, Gold, Aktien (S&P 500) und USDC. Einmal pro Woche (Montag, mit den Kursen vom Wochenschluss): Liegt ein Wert über seiner 200-Tage-Linie, bekommt er seinen Anteil, sonst wartet das Geld in USDC. Bitcoin bekommt in der Kaufzone den halben Anteil. Die Anteile richten sich nach der Schwankung (Ziel 10, 20 oder 50 % pro Jahr für den ganzen Topf, höchstens 50 % Bitcoin und je 70 % Gold und Aktien, auf 5 % gerundet). Umgeschichtet wird nur, wenn ein Wert dazukommt, rausfliegt oder um 10 Punkte daneben liegt. Mit `/rotation` kommt die Aufteilung sofort.
- **Chancen-Topf (Teil der Rotation):** 20 Projekte aus vier Themen (KI, Tokenisierung, Blockchains, DeFi), ohne Memes und ohne anonyme Coins. Offen nur, solange Bitcoin die Woche über seiner 100-Tage-Linie schließt. Kauf: höchster Schluss seit 60 Tagen, über der eigenen 100-Tage-Linie und 90 Tage stärker als Bitcoin. Je Coin 1, 2 oder 3 % vom ganzen Topf (nach Risiko), höchstens 5 Coins, höchstens 2 je Thema. Über dem Dreifachen des Startanteils wird der Teil darüber verkauft. Verkauf: Coin oder Bitcoin schließt die Woche unter der 100-Tage-Linie. Das Fundament (Einnahmen, Nutzung, ob beim Coin etwas ankommt) steht als Einschätzung mit Datum in `logic.js` (`ALT`) und sollte alle drei Monate geprüft werden. Es löst keine Käufe aus.

## Was die Tests ergeben haben (Bitcoin, Stand 22.12.2026)
- Bereich für 24 Stunden: an 3.637 Abenden seit 2017 zu 81 % eingehalten, in jedem Jahr zwischen 77 und 84 % (`check_out.js`).
- Chance, dass ein Stop erreicht wird: vorhergesagt 15 / 35 / 55 %, eingetreten 15 / 37 / 59 % (`touch.js`).
- Richtung des nächsten Tages: Ampel 2023 bis 2026 zu 50 % richtig (`dir.js`).
- Montag als Kauftag (`montag.py`): Bitcoin war seit 2017 montags um 8 Uhr im Schnitt 0,1 % günstiger als an den Tagen rundherum, statistisch nicht von Zufall zu unterscheiden (t = −1,0). In 3 von 14 Jahren war der Montag der günstigste Wochentag.
- Rund 5.000 Trades abends angepasst (`manage.js`): Alles schließen war am schlechtesten, Nachziehen und Einstand ungefähr neutral, halbe Position früh verkaufen kostete Gewinn. 1-Std.-Signale nach Kosten im Minus, 4-Std.-Signale leicht im Plus.
- Trading-Bot (`bot/bt.js`, mit den Funktionen der App), 2019 bis 21.12.2026, je Woche die 10 größten Coins von damals, 0,5 % Kosten je Seite: „Ausgewogen“ aus 1.000 $ rund 5.090 $ (23 % pro Jahr, höchstens 17 % Rückgang), seit 2022 rund 15 % pro Jahr. „Vorsichtig“ 12 % pro Jahr mit 10 % Rückgang, „Mutig“ 27 % mit 25 %, seit 2022 aber nicht mehr als „Ausgewogen“. 47 % der 189 Trades endeten im Plus (im Schnitt +36 %, Verlierer −10 %). Schlechteste 12 Monate −13 %, 21 % aller 12-Monats-Zeiträume im Minus. Bitcoin halten: 36 % pro Jahr mit 77 % Rückgang.
- Welcher Markt? Gleiche Regel, gleiche Größe, Gewinn seit 2019 aus 1.000 $ und wie viele von 9 einfachen Regeln seit 2022 im Plus waren: Coins 1–10 3.495 $ (9), Coins 11–40 2.838 $ (0), Coins 41–150 1.488 $ (0), Öl und Gas 1.279 $ (1), Silber 1.172 $ (3), Aktien-Index 1.109 $ (5), Gold 1.063 $ (6), Getreide und Zucker 945 $ (0), Platin, Palladium, Kupfer 916 $ (0), US-Einzelaktien 870 $ (2).
- Kerzenlänge (6 große Coins, 2020 bis Januar 2026, 0,4 % Gebühr), übrig von 1.000 $: 15 Minuten 0 $, 1 Stunde 3 $, 4 Stunden 2.057 $, 1 Tag 6.373 $. Je öfter gehandelt wird, desto mehr fressen die Gebühren.
- Gold: Auf 1-Stunden-Kerzen verloren alle Regeln nach Gebühren. Seit 2002 schlug keine Regel das Halten (10 % pro Jahr mit 46 % Rückgang). Als Baustein über der 200-Tage-Linie half es dem Bot (19,8 statt 17,0 % pro Jahr seit 2019).
- Grid-Bots schlugen das Halten bei Bitcoin, Ethereum und Gold mit keiner Einstellung, Short brachte bei großen Coins rund 1 % pro Jahr mit 21 % Rückgang, bei Gold nichts.
- Stop des Bots: zum Tagesschluss 1,35 R je Trade, feste Stop-Order 0,81 R (`trstop.js`, ältere Rechnung).
- Tagesverlauf: Werktags zwischen 15 und 18 Uhr (Wien) doppelt so viel Bewegung wie zwischen 5 und 14 Uhr, an US-Feiertagen fällt dieser Schub weg (`tagesverlauf.js`).
- US-Termine: In den zwei Stunden um CPI 1,8-mal, Fed 2,1-mal, NFP 1,4-mal, PCE 1,2-mal so viel Bewegung wie sonst (`ev7.js`).
- Flash Crash (Minutenkurse seit 2017, `crash/react.py` und `crash/pre.py`): Der erste Kaufkurs wurde 39-mal erreicht, seit 2022 noch 5-mal. Einen Tag nach dem Kauf stand Bitcoin 32-mal höher (Median +6,5 %), nach drei Tagen 31-mal (+9,5 %). 15 Minuten zu spät gekauft: 30-mal höher (+4,7 %). Außerhalb der Kaufzone nach drei Tagen verkauft: 26 von 34 im Plus, im Schnitt +8,8 %, schlechtester Fall −18 %. Tiefster Stand in den 30 Tagen nach dem Kauf: Median −13 %, schlimmster Fall −58 %. Aus der Vorwarnung wurde in 31 % der 131 Fälle ein Kaufkurs. Altcoins nur mit Tageskursen geprüft. Als Kaufzone gelten in diesem Test zwei der drei Kurs-Signale, weil es MVRV und Puell nicht für den ganzen Zeitraum gibt.
- Geld-Rotation (`rotation/bt.js`, `rotation/final.py`), 2018 bis Dezember 2026 mit 0,2 % Kosten: „Ausgewogen“ 14 % pro Jahr bei höchstens 14 % Rückgang, je nach Prüftag 12 bis 15 % und 14 bis 24 %. Bitcoin halten: 13 % pro Jahr mit 81 % Rückgang, S&P 500 halten: 14 % mit 34 %. Also nicht mehr Gewinn, aber viel kleinere Rückgänge. Seit 2013 brachte Bitcoin halten ein Vielfaches. Nur Gold und Aktien seit 2001: 7 % pro Jahr mit 14 % Rückgang, halb und halb gehalten 11 % mit 33 %. Alles in den gerade stärksten Wert zu stecken brachte kaum mehr, aber Rückgänge bis 56 %. Trendlinien zwischen 50 und 250 Tagen lieferten ähnliche Ergebnisse.
- Chancen-Topf (`alt/final.py`, `alt/zahlen.py`, mit den Funktionen der App `alt/bt.js`), jede Woche die 40 größten Coins von damals, auch abgestürzte, 0,4 % Kosten je Seite, Mittel über alle Prüftage: „Ausgewogen“ seit 2018 aus 1.000 $ rund 5.200 $ statt 3.260 $ (4.700 bis 5.900 $), Rückgang 17 statt 14 % (höchstens 21 %). Fast der ganze Vorteil kam 2020 und 2021: Seit 2022 waren es 13,5 statt 12,8 % pro Jahr, seit 2024 nichts mehr. 44 % der Käufe endeten im Plus, 12 % haben sich mindestens verdoppelt, der Schnitt der Verlierer lag bei −21 %. Mehr Bitcoin statt Altcoins (10 bis 15 % vom Topf) hätte ähnlich viel gebracht, aber mit größeren Rückgängen.
- Jede Woche in die stärksten Coins wechseln (`alt/grid.py`, 960 Varianten): 7 % waren besser als Bitcoin mit derselben Bremse, 39 % endeten im Minus. Je kürzer der Rückblick und je kleiner die Coins, desto schlechter. Lief mehr als die Hälfte der großen Coins 30 Tage besser als Bitcoin, verloren Altcoins in den vier Wochen danach im Mittel 3 % (`alt/saison.py`).

Die Tests dazu liegen in `tests/research` (Tageskurse von Coin Metrics, github.com/coinmetrics/data, als CSV nach `tests/research/data` legen und in `tests/research` mit `node` starten; für die Tests zu Ausblick und Trades `btc_1h.csv` und `btc_1d.csv` mit Zeit, Eröffnung, Hoch, Tief, Schluss, Volumen aus den Minutendaten von github.com/ff137/bitstamp-btcusd-minute-data). Vergangene Ergebnisse sind keine Garantie.

## Telegram als Fernbedienung
Der Server antwortet sofort (Webhook) und nur dem eigenen Chat. Befehle: `/heute`, `/trades`, `/alarm`, `/geld`, `/haushalt`, `/aufgaben`, `/ausblick`, `/rotation`, `/crash`, `/bot`, `/woche`, `/sicherung`, `/status`, `/hilfe`. Dazu versteht er kurze Sätze:

- `Alarm BTC 45000`, `Alarm Gold über 4200`
- `Gekauft 0,01 BTC bei 47000`, `Gold geschlossen bei 3650`
- `12,50 Essen`, `Ausgabe 45 Tanken gestern`, `Einnahme 500 Verkauf`
- `Aufgabe Müll rausbringen jeden Montag`, `Erinnere mich morgen an den Zahnarzt`

Unter den Meldungen sind Knöpfe zum Bestätigen. Jede Änderung lässt sich mit „Rückgängig“ zurücknehmen.

## OKX und Ledger
- **OKX:** nur lesen. Der Server holt einmal pro Stunde die Bestände, auf Knopfdruck auch sofort. Den Zugang (Berechtigung „Lesen“, kein Handel, keine Auszahlung) legst du bei OKX selbst an und trägst ihn nur bei Cloudflare ein.
- **Ledger:** über öffentliche Adressen oder den öffentlichen Schlüssel eines Kontos (xpub), abgefragt direkt im Browser (`wallet.js`). Die 24 Wörter werden nie gebraucht. Wer sie irgendwo eintippt, verliert seine Coins.

## Wenn etwas ausfällt
- Der Minuten-Lauf merkt, wenn der große 15-Minuten-Lauf ausbleibt, und meldet das per Telegram.
- Von außen ruft GitHub ungefähr einmal pro Stunde `/health` an (`.github/workflows/wache.yml`; geplant sind zwei Anrufe, GitHub lässt manche aus). Antwortet der Server nicht, entsteht hier ein Issue und GitHub schickt eine E-Mail. Läuft er wieder, schließt sich das Issue von selbst.
- Jede Nacht wird eine Kopie aller Einstellungen angelegt (35 Tage, Monatserster 400 Tage), sonntags kommt sie als Datei per Telegram. Zurückspielen geht auf der Seite „Sicherung“.

## Aufbau
- `index.html` – Oberfläche der App
- `logic.js` – Rechenlogik: Indikatoren, Score, Strategie-Regeln, Entscheidungen, Signal-Protokoll, Backtest, Strategie-Labor sowie Spot & Langfristig (Trendregel mit 10-Monats-Linie, Monatsplan, Langfrist-Test)
- `wallet.js` – leitet aus einem öffentlichen Schlüssel die Adressen eines Ledger-Kontos ab
- `manifest.webmanifest`, `icon-*.png` – damit die App am Startbildschirm ein eigenes Symbol hat und ohne Browserleiste läuft
- `metals.js` – Monatswerte von Gold und Silber seit 1960 (Weltbank, Commodity Price Data „Pink Sheet“, CC BY 4.0)
- `worker/` – Server bei Cloudflare: prüft alle 15 Minuten den Markt und jede Minute auf einen Flash Crash und Kurs-Alarme, führt Signal-Protokoll und Bot, sendet und versteht Telegram-Nachrichten, sichert die Daten und gleicht Einstellungen zwischen Geräten ab. `/health` sagt, ob alles läuft, `/widget` liefert öffentliche Marktdaten für das Handy-Widget
- `.github/workflows/wache.yml` – Ausfall-Wache von außen
- `tests/` – Tests der Rechenlogik (`node tests/test_logic.js .`), des Servers (`node --import ./tests/register.mjs tests/test_worker.mjs "$PWD"`) und der Ledger-Adressen (`node tests/test_wallet.mjs`)

## Geheimnisse
Schlüssel gehören nie in dieses (öffentliche) Projekt. `SYNC_KEY`, `TELEGRAM_TOKEN` und, falls gewünscht, `OKX_KEY`, `OKX_SECRET`, `OKX_PASS` werden nur bei Cloudflare unter „Variablen und Geheimnisse“ des Workers eingetragen. Sie gehören auch in keinen Chat und auf keinen Screenshot.
