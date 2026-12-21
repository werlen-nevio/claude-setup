# HUD

Eine Instrumentenleiste direkt über dem Prompt-Feld, in Black & Amethyst, als Ersatz für die Bridge-Seitenleiste.

| Instrument | Zeigt |
| --- | --- |
| ◆ Modell | Modell und Effort (Effort erscheint nach der ersten Antwort) |
| Context | Füllung des Context-Fensters in % und Tokens |
| 5h-Limit | Verbrauch des 5-Stunden-Fensters und Zeit bis zum Reset |
| Woche | Verbrauch des Wochenlimits und Zeit bis zum Reset |
| Kosten | geschätzte Kosten der Session und Laufzeit |
| Git | Branch, geänderte Dateien, ↑ ahead und ↓ behind |

Die Balken sind flach und ohne Glow: amethystfarben, ab 60 % amber und ab 85 % rot. Während Claude arbeitet, pulsiert die Raute, und über den Context-Balken läuft ein leiser Lichtschein.

Limits erscheinen, sobald die erste Antwort sie mitgeliefert hat. Bei schmalem Fenster fällt zuerst Git weg, dann die Kosten.

Die Leiste hat keinen Schliessen-Knopf und bleibt stehen. Wer sie doch einmal ausblenden will, tippt `/hud`, das gleiche holt sie zurück.

Die Leiste liest `$.session.usage()` alle 2 s und zeichnet nur neu, wenn sich eine Zahl geändert hat. `git status` läuft alle 10 s und nach Tools, die Dateien ändern können. Sonst laufen keine Prozesse und nichts geht ins Netz.
