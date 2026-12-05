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

`herunterziehen` robuster (seit 0.5.0). Ohne Zutun der App:

- Ein zweiter Finger, touchcancel, ein verlorener Griff (`pointercancel`, `lostpointercapture`) oder
  ein Element (auch der Griff), das während des Zugs aus dem DOM fällt, lassen das Blatt
  zurückgleiten, statt es unten hängen zu lassen. Das Ende des Fingers wird auch am berührten
  Element und am `document` gehört.
- Nach dem Zurückgleiten und nach dem Schließen bleibt kein Inline-`transition` mehr stehen (bisher
  dauerhaft `none` bzw. der Übergang) – CSS-Übergänge der App am Blatt gelten wieder.
- Liegt das Blatt beim Anhängen schon in einem `<dialog>` (oder ist es einer), steht es nach
  Schließen und (erneutem) Öffnen wieder oben. Wird der Dialog während des 200 ms langen
  Hinausgleitens anders geschlossen, ruft der Zeitgeber `schliessen` sofort (nicht 200 ms später an
  einem neu geöffneten Blatt); ist er schon wieder offen, entfällt er. Wird das Blatt in dieser Zeit
  abgebaut, schließt es sofort (bisher nach 200 ms). Sonst ruft die App `zuruecksetzen(blatt)`.

Bewusst geändertes Verhalten:

- touchcancel und `pointercancel` am Griff brechen ab: Das Blatt federt zurück, auch nach einem
  weiten Zug (bisher zählten sie als Loslassen und konnten schließen).
- Ein zweiter Zeiger am Griff bricht den Zug ab; am Griff zählt nur der Zeiger, der begonnen hat.
- Tempo beim Loslassen: aus den letzten 50 ms davor (bei 60 Hz die letzten 2–3 Punkte), geteilt
  durch mindestens 30 ms (bisher nur die letzten zwei Ereignisse, ohne Zeitpunkt des Loslassens).
  Ziehen, halten, loslassen federt jetzt zurück; schnell ziehen und am Ende abbremsen bleibt wie
  bisher offen. Die Schwellen bleiben (¼ der Höhe bzw. 80 px; 0,6 px/ms ab 30 px).

Neu und freiwillig: `zuruecksetzen(blatt)` stellt ein Blatt ohne Versatz hin und verwirft ein
ausstehendes Schließen – beim Öffnen aufrufen, wenn das Blatt nicht in einem `<dialog>` liegt.
Option `sofortHalten`: hält den Finger schon in den ersten Pixeln, wenn er eindeutig nach unten geht
und das Blatt oben steht (kein Gummiband des Inhalts auf dem iPhone); ohne sie wie bisher.

Gesten für Klicktests (seit 0.5.0): `beruehren(page, schritte)` spielt Finger Schritt für Schritt
(aufsetzen, bewegen, abheben, zweiter Finger, `abbrechen` für touchcancel) – in Chromium echt über
CDP, in WebKit (dort gibt es `new Touch` nicht) als nachgebaute Touch-Ereignisse mit `touches` und
`changedTouches` – dort ohne Zeigerereignisse (einen Griff damit nicht testen), ohne Scrollen und
immer `cancelable`. `blattZiehen(page, blatt, dy, { griff, von, halten, zweiterFinger, abbrechen })`
zieht ein Blatt mit dem Finger herunter, beginnend in der Mitte bzw. unter dem Griff.
