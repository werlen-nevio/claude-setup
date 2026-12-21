# Sternwarte

Ein Black-&-Amethyst-Theme für die Claude Desktop App (Code-Tab), angelehnt an Bearded Theme Black & Amethyst und so gebaut, dass die App aussieht wie dieses Theme in VS Code.

- **Flach (Standard):** fast schwarze, flache Flächen ohne Hintergrundbild, wie im Editor. Akzent Amethyst `#a85ff1`, Text `#c8d0d9`, Flächen `#0c0f11` bis `#1a1e24`.
- **Palette im Code:** Keywords amethyst, Strings grün, Literale magenta, Namen rot und Variablen amber. Nur dunkel.
- **Git und GitHub:** keine eigenen Farben. Offen, merged, draft, closed sowie hinzugefügt, geändert und gelöscht behalten die Originalfarben der App, damit der Status auf einen Blick lesbar bleibt.
- **Nachrichten:** deine Nachrichten in einer ruhigen Box mit Amethyst-Rand, Claudes Antworten als normaler Text, Tool-Zeilen in Code-Schrift.
- **Szene (optional):** ein Amethyst-Nachthimmel mit treibenden Nebeln, Sternen, einem Ringplaneten und einer kleinen Sternwarte. Claudes Antworten stehen dann auf dunklen Karten, damit sie über den Sternen lesbar bleiben.
- **Klang** (erst nach Klick auf den Lautsprecher in der Titelleiste): ein leises Summen mit seltenen Glocken und kurze Töne beim Senden, Fertigwerden, Nachfragen und bei Fehlern.

## Befehle

| Befehl | Wirkung |
| --- | --- |
| `/sternwarte` | an/aus umschalten |
| `/sternwarte flach` | flacher Look wie in VS Code (Standard) |
| `/sternwarte szene` | Sternenhimmel als Hintergrund |
| `/sternwarte aus` | Theme aus, bleibt auch in neuen Sessions aus |

Die Wahl wird gespeichert und gilt auch für neue Sessions. Wer vorher `still` gewählt hatte, bekommt jetzt den flachen Look.

Wirkt nur in lokalen Sessions der Desktop App. Terminal und VS Code zeichnen keine Themes, Cloud-Sessions haben den Mod nicht.

## Palette neu erzeugen

`hooks/palette.ts` ist generiert. Nach einem Claude-Code-Update, oder wenn sich die Grundfarben ändern sollen, mit dem `make-colors.js` aus Claude Codes plugin-authoring-Skill neu erzeugen:

```
node scripts/palette.mjs <Pfad zu make-colors.js>
```

Das Skript bricht ab, wenn die Desktop App die Palette wegen zu wenig Kontrast nicht zeichnen würde.
