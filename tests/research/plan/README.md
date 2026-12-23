# Test der Aufteilung („Ein Plan für das ganze Geld“)

Frage: Wie viel Geld gehört in welchen Topf, und was bringt der Ausgleich einmal im Jahr?

Gerechnet mit Tageskursen vom 1.1.2019 bis 21.12.2026. Langfristig = Bitcoin durchgehend gehalten, Rotation und Trading = Tageskurven aus `../rotation/bt.js` und `../bot/bt.js` (je nach Risiko „Vorsichtig“ oder „Ausgewogen“, 0,4 bis 0,5 % Kosten je Seite), Crash-Kasse und Bargeld = 2 % Zinsen. Steuern nicht eingerechnet.

| Risiko | Langfristig / Rotation / Trading / Crash + Bargeld | pro Jahr | Rückgang | seit 2022 | Rückgang |
|---|---|---|---|---|---|
| Vorsichtig | 10 / 35 / 15 / 40 | 13,6 % | 16 % | 7,9 % | 9 % |
| Ausgewogen | 25 / 35 / 15 / 25 | 24,4 % | 32 % | 11,7 % | 20 % |
| Mutig | 45 / 30 / 15 / 10 | 31,9 % | 47 % | 11,7 % | 34 % |

- Ausgleich alle drei Monate oder einmal im Jahr machte kaum einen Unterschied. Ganz ohne Ausgleich war der größte Rückgang bei „Ausgewogen“ 61 statt 32 %, bei etwas weniger Gewinn, weil Bitcoin immer größer wurde.
- Bot und Rotation laufen in den Wochenwerten zu 0,62 gleich (`mischung.js`). Halb und halb statt nur Bot: größter Rückgang 13,6 statt 17,4 %, Gewinn 19,3 statt 22,7 % pro Jahr.
- Beim Bot lag im Schnitt 52 % des Kontos in bar. Mit 2 % Zinsen darauf: 23,9 statt 22,6 % pro Jahr, seit 2022 16,5 statt 15,3 % (`zinsen.js`).
- Mit Ethereum, Solana und XRP im langfristigen Topf sah es noch besser aus. Diese Werte sind aber rückblickend ausgesucht, deshalb zählt hier nur Bitcoin.
