# Bausteine

Gemeinsame Svelte-Bausteine für die eigenen Apps von Thomas (Reise-App, Kniffelblock und künftige).
Nur Bedienelemente – keine Daten, keine Schlüssel.

| Baustein                                     | Wofür                                                                         |
| -------------------------------------------- | ----------------------------------------------------------------------------- |
| `@schneeball2/bausteine/WischZeile.svelte`   | Listenzeile: nach links wischen zeigt „Löschen“, durchwischen löscht          |
| `@schneeball2/bausteine/herunterziehen`      | Blatt von unten zum Herunterziehen (Svelte-Attachment)                        |
| `@schneeball2/bausteine/zurueckgeholt`       | „Rückgängig“ melden: die zurückgeholte Zeile gleitet auf                      |
| `@schneeball2/bausteine/test/wischen`        | Gesten für Klicktests (Playwright): wischen, drücken, ziehen, zoomen, Finger  |
| `@schneeball2/bausteine/GleitSegment.svelte` | Umschalter mit gleitender Pille (Reiter oder Auswahl), seit 0.7.0             |
| `@schneeball2/bausteine/KachelZeile.svelte`  | Zeile mit Symbolkachel, Titel, Unterzeile, rechts Wert groß, seit 0.8.0       |
| `@schneeball2/bausteine/TagesGruppe.svelte`  | Ein Tag einer Liste: Kopf mit Summe, Zeilen als Karte, weich zu, seit 0.8.0   |
| `@schneeball2/bausteine/zuklappen`           | Zu- und Aufklappen ohne Sprung (`out:zuklappen`, `in:aufklappen`), seit 0.8.0 |
| `@schneeball2/bausteine/passkey`             | Mit Passkey anmelden: Fähigkeit, Optionen vorab, Ablauf, Texte, seit 0.9.0    |
| `@schneeball2/bausteine/passkey-einrichten`  | Passkeys anlegen, auflisten, entfernen, einmal fragen, seit 0.11.0            |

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

`ZweiSpalten` mit `rechtsFest` (seit 0.6.0, freiwillig; ohne die Option bleibt alles wie bisher, auch
mit `fest`): Breit (ab 1000 px, nur mit `links`) bleibt die rechte Spalte stehen, links scrollt mit
der Seite – Herunterziehen, Nachladen am Listenende und der klebende Kopf der App hängen weiter am
Seiten-Scroll. `kopf` steht dann (wie bei `fest`) über rechts und klebt mit. Oben wie `fest`:
`env(safe-area-inset-top)` + 20 px + `--titelleiste` (Höhe des klebenden Kopfs der App, sonst 0;
ändert er sich, gleiten Kopf und rechts mit `--dauer-klein`/`--feder`). Ist rechts kurz, scrollen Rad
und Finger über rechts die Seite wie bisher. Ist rechts länger als der Bildschirm, scrollt die rechte
Spalte für sich und endet über `--ueber-leiste` bzw. `--ueber-unten`; am Ende geht es mit der Seite
weiter. Damit Schatten der Karten nicht abgeschnitten werden, hat die rechte Spalte Luft: Innenabstand
mit gleich großem negativem Rand – der Inhalt steht wie ohne, die Spalte ragt aber so weit in den
Spaltenabstand und in den Seitenrand (siehe Stellgrößen unten). Die Höhe von `kopf` misst der
Baustein selbst (`--kopf-hoehe` an der Hülle; nur breit, mit `rechtsFest` und `links`). `fest` und
`rechtsFest` zusammen: beide Spalten stehen, die Seite scrollt kaum noch, nur rechts für sich. Schmal
(unter 1000 px) ändert die Option nichts.

Stellgrößen der App für `rechtsFest` (seit 0.6.1; ohne Angabe wie 0.6.0):

- `--rechts-luft` (Standard 12 px): Luft rechts und unten – so groß wie der Schatten der Kinder
  hinausreicht (Unschärfe plus Versatz, z. B. 60 px für einen Schatten mit 50 px Unschärfe). Zur
  linken Spalte hin höchstens der leere Spaltenabstand (24 px), damit die Luft nichts Klickbares der
  linken Spalte verdeckt; ein Schatten, der weiter nach links reicht, wird dort abgeschnitten.
- `--rechts-luft-oben` (Standard `--rechts-luft`, höchstens 16 px): Luft oben. Mehr als 16 px (der
  Abstand zum Kopf) lässt gescrollten Inhalt über den unteren Teil des Kopfs gleiten; ein Schatten,
  der weiter als 16 px nach oben reicht, wird deshalb oben am Rand der Spalte abgeschnitten (Schatten
  mit Versatz nach unten fallen dort kaum auf).

Bedingungen für `fest` und `rechtsFest`:

- Über `ZweiSpalten` steht in der Seite nichts außer dem Abstand oben (20 px unter dem sicheren
  Bereich bzw. `--titelleiste`). Die Höhe der stehenden Spalte rechnet mit dieser Lage; steht etwas
  darüber, ragt ihr Ende unter `--ueber-unten`, bis die Seite um dieses Stück gescrollt ist.
- Kleben bricht, wenn ein Vorfahr `overflow` anders als `visible`/`clip` hat (auch
  `overflow-x: hidden` an `body` oder `.seite`), oder `transform`, `filter` oder `contain` trägt.
- Rechts wird `overflow-y: auto`, damit auch `overflow-x` nicht mehr sichtbar: Was seitlich mehr als
  `--rechts-luft` hinausragt, wird abgeschnitten.
- Seitenrand: Zwischen dem rechten Rand der Spalte und dem Bildschirmrand (Innenabstand der `.seite`
  plus deren Außenabstand) muss mindestens `--rechts-luft` Platz sein, sonst entsteht waagerechtes
  Scrollen.
- Kinder der rechten Spalte schrumpfen nicht (seit 0.6.1; in 0.6.0 wurde ein Kind mit
  `overflow: hidden` in einer scrollenden Spalte gestaucht): Mit `rechtsFest` liegen sie in einer
  inneren Hülle `.rechts-innen` (Spalte mit 16 px Abstand, `flex-shrink: 0`).
- Apps mit „Herunterziehen zum Abgleichen“: nicht starten, wenn der Finger in der rechten Spalte liegt
  und deren `scrollTop` größer als 0 ist.

## 0.7.0: GleitSegment, Marke der HeldAngabe über Tokens

`GleitSegment` (aus Tricount, dort unverändert): Umschalter mit gleitender Pille – `punkte`
(`{ id, name }[]`), `bind:wert`, `rolle` `tabs` (Reiter einer Seite: `tablist`/`tab`,
`aria-selected`) oder `radio` (Auswahl im Formular: `radiogroup`/`radio`, `aria-checked`), `klein`,
`label` (Name der Gruppe), `onwechsel`, `aus` (alle Teile aus, auch die Pfeiltasten). Den Wert
hält entweder `bind:wert`, oder die App führt ihn selbst mit `gefuehrt`: Dann ändert die Komponente
`wert` nie, ruft nur `onwechsel`, und die Pille bleibt stehen, bis die App den neuen Wert
hereingibt (lehnt sie ab, z. B. weil eine Erlaubnis fehlt, bleibt alles, wie es war). Ohne `bind:`
und ohne `gefuehrt` zeigt die Komponente die Wahl sofort, auch wenn die App sie nicht übernimmt.
Steht `wert` in keinem Punkt, ist der erste Teil per Tab erreichbar. `class` kommt zu `gleit` dazu. Dazu `rolle="gruppe"`: Knöpfe mit
`aria-pressed` in einer `group`, alle per Tab erreichbar (für Apps, deren Klicktests so prüfen). Weitere
Attribute (z. B. `data-ansehen`) landen an der Hülle. Pfeiltasten wechseln, Pos1/Ende springen, nur der gewählte
Teil ist per Tab erreichbar. Alle Teile gleich breit; nur `transform`, ohne Bewegung springt die
Pille. Optik aus der App, ohne Angabe genau wie bisher in Tricount:

| Token                  | Wofür                       | ohne Angabe                                                         |
| ---------------------- | --------------------------- | ------------------------------------------------------------------- |
| `--segment-grund`      | Fläche des Umschalters      | `--flaeche-2`                                                       |
| `--segment-an`         | Pille                       | (muss die App setzen)                                               |
| `--segment-schatten`   | Schatten der Pille          | `0 2px 10px rgb(var(--schatten-ton) / 0.14)`                        |
| `--segment-gewicht`    | Schrift der Teile           | 600                                                                 |
| `--segment-gewicht-an` | Schrift des gewählten Teils | 700                                                                 |
| dazu                   | Größen, Ecken, Bewegung     | `--groesse-15`/`-14`, `--radius-rund`, `--dauer-antwort`, `--feder` |

`HeldAngabe`: Die Marke („WANN“) nimmt seit 0.7.0 Tokens der App – `--held-marke-schrift`,
`--held-marke-groesse`, `--held-marke-gewicht`, `--held-marke-sperrung`, `--held-marke-versalien`
(Wert für `text-transform`, z. B. `none`), `--held-marke-deckkraft`. Ohne sie wie bisher:
Schreibmaschinenschrift (`--schrift-mono`), 12 px, gesperrt 0,08em, Großbuchstaben, Deckkraft 0,85.

Seit 0.8.0 (aus Quitt): `KachelZeile` – Symbolkachel in einer Farbe (`farbe`, Fläche getönt; das
Symbol als Snippet `symbol`, jede App hat ihr eigenes), Titel einzeilig mit „…“, leise Unterzeile,
rechts `wert` groß und `zweit` leise (Text oder Snippet), `ende` ganz rechts (Chip, Knopf); `zeilen`
begrenzt den Titel (1 mit „…“, 0 ganz). Mit
`href` ein Link, mit `onclick` ein Knopf, sonst ein `div`. Ohne Tokens wie in Quitt; die App setzt
`--kachelzeile-…` (Abstand, Kachel, Tönung, Gewichte, Schrift des Werts, Farbe beim Drücken).

`TagesGruppe` – Kopf (`h2` nur mit dem Namen, Stil der App) und daneben rechts die fertige `summe`
(kein eigener Bereich für VoiceOver), darunter `ul` mit der Klasse
`karte` (Vorgabe `zeilenkarte` der App). Klappt weich zu (`weg`, `geloescht`) und gleitet nach
„Rückgängig“ auf. `zuklappen` bringt die Übergänge dazu und für Zeilen mit `WischZeile`:
`wischKlappt` (an `ontransitionrun` des `li`), `klappendNachfuehren`, `klappenGemeldet`. Dauer aus
`--dauer-klein` (sonst 0,2 s).

## 0.8.1: WischZeile – Tippen auf „Löschen“ gleich nach dem Wischen

Nach einem Wischen schluckt `WischZeile` 300 ms lang den Klick, damit das Loslassen über „Löschen“
nicht als Tippen darauf zählt. Seit 0.8.1 nur noch den Klick dieser Geste: Ein neues Berühren in der
Zeile beendet das. Vorher hing es nur an der Uhr – lief `hoch()` spät (Handy beschäftigt, Klicktest
unter Last), fiel ein schon wartendes echtes Tippen auf „Löschen“ in das Fenster und ging verloren
(Review der Reise-App, 22.12.2026).

## 0.9.0: Mit Passkey anmelden

`passkey` (aus der Reise-App) bringt alles außer Aussehen, Server und Übernahme der Anmeldung. Es legt
keine Passkeys an.

```svelte
<script>
	let passkey = $state.raw({ gefragt: false, zeigen: false, bereit: false, laeuft: false });
	const p = passkeyAnmeldung({ senden, stand: (s) => (passkey = s) });
	onMount(() => p.starten());

	async function tippen() {
		const e = await p.tippen((antwort) => uebernehmen(antwort));
		if (e.art === 'angemeldet') weiter();
		if (e.art === 'fehler') fehler = e.text;
	}
</script>

{#if passkey.gefragt}
	{#if passkey.zeigen}
		<button disabled={!passkey.bereit || passkey.laeuft} onclick={tippen}
			>Mit Passkey anmelden</button
		>
	{/if}
	<!-- Formular mit E-Mail und Passwort -->
{/if}
```

- `senden(weg, koerper)`: POST an den Server der Konten, `optionen-anmelden` gibt die Optionen als JSON
  (mit `challenge`), `anmelden` bekommt `{ antwort }`. Fehler mit `status` (0 = keine Verbindung) und
  `message` (bei 400, 403 und 503 der Satz für die Person).
- `uebernehmen` prüft in der App, wem die Anmeldung gehört, bevor sie gilt: Ein Passkey kann zu einem
  anderen Konto gehören als die Daten auf dem Gerät. Wirft es, ist nichts angemeldet.
- Das Formular erst mit `gefragt` zeigen (höchstens 0,2 s): Der Knopf steht dann von Anfang an da, notfalls gesperrt
  (0.11.0). Weg geht er nur, wenn Gerät oder Server es nicht können, und nicht unter dem Finger.
- `tippen` direkt im Klick aufrufen, ohne `await` davor (Safari).
- Verschwindet das Formular während der Abfrage, endet sie (seit 0.9.1).
- Klicktests: `passkeyGeraet(page)` aus `test/passkey` (virtueller Authenticator, nur Chromium).
- Tests: `npm test` (Node, ohne Paket).

## 0.10.0: Passkey im Feld vorschlagen (Autofill)

Zusätzlich zum Knopf bietet der Browser den Passkey dort an, wo man sonst E-Mail und Passwort einfüllt
(„conditional mediation“). Nur mit `vorschlag`; ohne ändert sich nichts.

```svelte
const p = passkeyAnmeldung({
	senden,
	stand: (s) => (passkey = s),
	vorschlag: { uebernehmen, ergebnis: (e) => e.art === 'fehler' && (fehler = e.text) }
});
$effect(() => p.ruhen(laeuft || !formularZuSehen));

<input type="email" autocomplete="username webauthn" />
```

- `webauthn` steht als letztes Wort in `autocomplete`. Ein Feld mit `readonly` bekommt keine Vorschläge: Steht die
  E-Mail fest, gehört es ans Passwort (`current-password webauthn`).
- `uebernehmen` ist dieselbe Funktion wie bei `tippen`, mit derselben Prüfung, wem die Anmeldung gehört.
- Es läuft immer nur eine Abfrage. `tippen` bricht die wartende ab und fragt im selben Tippen selbst; `ruhen(true)`
  beendet sie, solange ein Passwort geprüft wird oder das Feld nicht zu sehen ist.
- Knopf und Vorschlag teilen sich eine Challenge, der Server bekommt keine Anfrage mehr als bisher. Nach 4 Minuten,
  beim Zurückkehren in die App und 30 Sekunden nach einem Fehlschlag holt der Baustein eine neue und wartet damit weiter.
- Klicktests: Der virtuelle Authenticator wählt im Feld sofort selbst. Deshalb `passkeyGeraet(page, { zustimmen: false })`
  (seit 0.10.2), Knöpfe mit `geraet.bestaetigen(knopf)`, im Feld wählen mit `geraet.zustimmen(true)` vor dem Öffnen.

0.10.1: Verschwindet das Formular, während der Server eine Anmeldung mit Passkey prüft, übernimmt der Baustein sie nicht mehr
(vorher konnte eine späte Antwort ein inzwischen angemeldetes anderes Konto ersetzen). Soll sie noch gelten, das Formular
stehen lassen, solange `laeuft`. Beim Zurückkehren in die App wartet der Vorschlag gleich wieder.

## 0.11.0: Passkeys einrichten, späte Antwort des Geräts

**Späte Antwort:** Brauchte das Gerät länger als 0,2 s, fehlte der Knopf „Mit Passkey anmelden“ bis zum nächsten Öffnen. Jetzt
steht er gesperrt an seinem Platz (höchstens 3 s) und wird frei, sobald Gerät und Server geantwortet haben. Sagt das Gerät
nein oder gar nichts, geht er wieder, aber nicht unter dem Finger und nicht, solange jemand in einem Feld schreibt (bis dahin
gesperrt). Ein Ja nach mehr als 3 s zählt auch noch: Der Vorschlag im
Feld geht gleich, der Knopf kommt dazu, sobald niemand tippt oder schreibt. An den Apps ändert sich dafür nichts.

**Einrichten** (`passkey-einrichten`): für Apps, deren Konto auf einem anderen Server liegt. Aussehen und Senden bleiben in der App.

```js
const e = passkeyEinrichten({ senden, praefix: 'meineapp', tag: () => '2026-12-27' });

// Nach Passwort und Code: die Kennung des Servers, dann einmal fragen
if (
	e.merken(antwort.meta?.einrichten, kontoId) &&
	(await e.angebotPruefen()) &&
	e.angebotMerken(kontoId)
)
	zeigen();

// Direkt im Klick, ohne await davor (Safari)
const ergebnis = await e.hinzufuegen();
```

- `senden(weg, koerper)` mit `verfuegbar`, `liste`, `optionen`, `anlegen`, `entfernen`; Fehler wie bei `passkey`. Nur wenn
  `verfuegbar` mit `{ verfuegbar: true, rpId }` antwortet, zeigt die App etwas davon (`moeglich()`).
- Geht die Antwort auf `anlegen` verloren, sieht `hinzufuegen` in der Liste nach (beim nächsten Tippen noch einmal): Ist er da,
  kommt `hinzugefuegt`, sonst ein neuer Versuch. Nach `entfernen` liegen gleich neue Optionen bereit.
- Die Kennung steht nur im Speicher. In `localStorage` liegen `<praefix>-passkey-angebot-<konto>` (schon gefragt) und
  `<praefix>-passkey-hier` (welcher Passkey von diesem Gerät stammt). `vergessen()` aufrufen, wenn das Blatt zugeht, das Konto
  wechselt oder jemand abmeldet; eine offene Abfrage endet dann.
- `wachhalten()` hält die Optionen frisch, solange das Blatt offen ist.
- Wird ein Passkey entfernt oder lehnt der Server einen neuen ab, erfährt es der Schlüsselbund (Safari 26+).
