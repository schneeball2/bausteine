# Bausteine

Gemeinsame Svelte-Bausteine für die eigenen Apps von Thomas (Reise-App, Kniffelblock und künftige).
Nur Bedienelemente – keine Daten, keine Schlüssel.

| Baustein                                   | Wofür                                                                        |
| ------------------------------------------ | ---------------------------------------------------------------------------- |
| `@schneeball2/bausteine/WischZeile.svelte` | Listenzeile: nach links wischen zeigt „Löschen“, durchwischen löscht         |
| `@schneeball2/bausteine/herunterziehen`    | Blatt von unten zum Herunterziehen (Svelte-Attachment)                       |
| `@schneeball2/bausteine/zurueckgeholt`     | „Rückgängig“ melden: die zurückgeholte Zeile gleitet auf                     |
| `@schneeball2/bausteine/test/wischen`      | Gesten für Klicktests (Playwright): wischen, drücken, ziehen, zoomen, Finger |

## Einbinden

```json
"@schneeball2/bausteine": "github:schneeball2/bausteine#<commit>"
```

Immer auf einen festen Stand (ganze Commit-Prüfsumme; Tags kann Claude aus der Sitzung nicht pushen).
Ein Fix: hier ändern, `version` in `package.json` anheben, dann in jeder App den Stand anheben – mit
eigenem Pull Request und Klicktests dort.

`WischZeile` mit `pruefen` (seit 0.2.0): vor dem Löschen, solange die Zeile noch steht – `false`
lässt sie zurückgleiten (z. B. „steht noch in Ausgaben“ oder eine Rückfrage, die mit ✕ endet).

Farben kommen aus der App: `--wisch-flaeche`, `--wisch-linie`, `--wisch-rot` (sonst `--karte`,
`--rand`, ein festes Rot).

Bewegung kommt aus der App, wenn sie welche hat (seit 0.3.0): `--dauer-klein` und `--feder` für das
Gleiten von `WischZeile` und `herunterziehen` (sonst wie bisher 0,2 s bzw. 0,22 s und `ease`). Die
Wartezeiten im Skript rechnen mit 0,2 s – `--dauer-klein` bleibt deshalb bei 0,2 s.

Seit 0.4.0 auch (aus der Reise-App, in Tricount gleich): `ZweiSpalten` (Grenze `BREIT_AB` in
`zweispalten`; unten bis `--ueber-leiste` bzw. `--ueber-unten`), `InfoKnopf` (Rahmen der Blase
`--infoknopf-rand`), `Schalter`, `HeldAngabe` und `weitergeben` (`weitergebenMit(zeigeHinweis)` gibt
`kopieren` und `teilen` mit dem Hinweis der App). Größen, Ecken und Dauern kommen aus den Tokens der
App (`--groesse-…`, `--radius-…`, `--dauer-…`, `--feder`), ohne sie gelten die bisherigen Werte.

`herunterziehen` robuster (seit 0.5.0) – Fehlerbehebungen, ohne dass die App etwas ändern muss:

- Ein zweiter Finger, touchcancel, ein verlorener Griff (`lostpointercapture`) oder ein Element, das
  während des Zugs aus dem DOM fällt, brechen den Zug ab; das Blatt gleitet zurück, statt unten
  hängen zu bleiben. Das Ende des Fingers wird auch am berührten Element und am `document` gehört.
- Liegt das Blatt in einem `<dialog>`, steht es nach Schließen und (erneutem) Öffnen wieder oben.
  Wird der Dialog während des Hinausgleitens anders geschlossen, ruft der Zeitgeber `schliessen`
  sofort (nicht 200 ms später an einem neu geöffneten Blatt); ist er schon wieder offen, entfällt er.
- Schnippen zählt nur aus den letzten 100 ms vor dem Loslassen (mindestens 30 ms gemessen):
  ziehen, halten, loslassen federt zurück. Die Schwellen bleiben (¼ der Höhe bzw. 80 px; 0,6 px/ms
  ab 30 px).

Neu und freiwillig: `zuruecksetzen(blatt)` stellt ein Blatt ohne Versatz hin und verwirft ein
ausstehendes Schließen – für Blätter ohne `<dialog>` beim Öffnen aufrufen. Option `sofortHalten`:
hält den Finger schon in den ersten Pixeln, wenn er eindeutig nach unten geht und das Blatt oben
steht (kein Gummiband des Inhalts auf dem iPhone); ohne sie wie bisher.

Gesten für Klicktests (seit 0.5.0): `beruehren(page, schritte)` spielt Finger Schritt für Schritt
(aufsetzen, bewegen, abheben, zweiter Finger, `abbrechen` für touchcancel) – in Chromium echt über
CDP, in WebKit (dort gibt es `new Touch` nicht) als nachgebaute Touch-Ereignisse mit `touches` und
`changedTouches`; `blattZiehen(page, blatt, dy, { halten, zweiterFinger, abbrechen })` zieht ein
Blatt herunter.
