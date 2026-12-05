// Blatt von unten zum Herunterziehen wie auf dem iPhone: am Griff oben (Zeigerereignisse, der Griff
// braucht `touch-action: none`) oder mit dem Finger irgendwo, solange das Blatt ganz oben steht –
// nicht aus Feldern heraus (Text markieren) und nicht aus `ausnahmen` (z. B. waagerecht scrollende
// Tabellen). Weit genug gezogen (ein Viertel der Höhe, mindestens 80 px) oder schnell geschnippt
// (über 30 px) schließt es, sonst federt es zurück. `fest`: folgt dem Finger nur zäh und bleibt.
// `darfZu` fragt erst beim Loslassen (z. B. „Änderungen verwerfen?“). Nur Finger und Stift, keine
// Maus – am Computer schließt Tippen daneben.
//
// Seit 0.5.0 bleibt nie ein Versatz stehen: Ein zweiter Finger, touchcancel, verlorener Griff
// (lostpointercapture) oder ein Element, das während des Zugs aus dem DOM fällt, brechen den Zug ab
// und lassen das Blatt zurückgleiten. Liegt das Blatt in einem <dialog>, steht es nach Schließen und
// Öffnen wieder oben; sonst ruft die App `zuruecksetzen(blatt)` beim Öffnen.

const ohneBewegung = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Tempo nur aus den letzten 50 ms vor dem Loslassen (bei 60 Hz die letzten 2–3 Punkte), geteilt
 * durch mindestens 30 ms: Ein Finger, der am Ende steht oder fast steht, schnippt nicht
 */
const TEMPO_FENSTER = 50;
const TEMPO_MINDEST = 30;

/** @type {WeakMap<HTMLElement, () => void>} */
const zuruecksetzer = new WeakMap();

/**
 * Blatt sofort ohne Versatz hinstellen: bricht einen laufenden Zug ab und verwirft ein noch
 * ausstehendes Schließen (die App öffnet es gerade neu). Für Blätter ohne `herunterziehen` nichts.
 * @param {HTMLElement} blatt
 */
export function zuruecksetzen(blatt) {
	zuruecksetzer.get(blatt)?.();
}

/**
 * Als Svelte-Attachment: `{@attach herunterziehen({ … })}` am Blatt.
 * @param {import('./herunterziehen.d.ts').HerunterziehenOptionen} o
 * @returns {(blatt: HTMLElement) => () => void}
 */
export function herunterziehen(o) {
	return (blatt) => {
		let startY = 0;
		let letzteY = 0;
		let letzteZeit = 0;
		/** @type {{ y: number; t: number }[]} */
		let spur = [];
		let zieht = false;
		let entschieden = false;
		/** Was zuletzt hier gesetzt wurde – nur das wird wieder entfernt */
		let gesetzt = '';
		/** @type {ReturnType<typeof setTimeout> | undefined} */
		let zeitgeber;
		/** Übergang, den zuletzt dieses Modul gesetzt hat – nur der wird wieder entfernt */
		let uebergang = '';
		/** @type {ReturnType<typeof setTimeout> | undefined} */
		let uebergangRueckfall;
		const fest = () => o.fest?.() ?? false;

		/** @param {number} dy @param {boolean} gleiten */
		function setzen(dy, gleiten) {
			// Dauer und Kurve aus der App, wenn sie welche hat (--dauer-klein, --feder); das Schließen
			// wartet 200 ms – die App hält --dauer-klein deshalb bei 0,2 s
			uebergangWarten(false);
			uebergang =
				gleiten && !ohneBewegung()
					? 'transform var(--dauer-klein, 0.2s) var(--feder, ease-out)'
					: 'none';
			blatt.style.transition = uebergang;
			const weg = fest() ? dy / 4 : dy;
			gesetzt = weg > 0 ? `translateY(${weg}px)` : '';
			blatt.style.transform = gesetzt;
			// Zurück auf 0: danach gehört der Übergang wieder der App
			if (!gesetzt) {
				if (uebergang === 'none') uebergangFertig();
				else uebergangWarten(true);
			}
		}

		/** @param {boolean} an Auf das Ende des Zurückgleitens warten (oder nicht mehr) */
		function uebergangWarten(an) {
			clearTimeout(uebergangRueckfall);
			blatt.removeEventListener('transitionend', uebergangEnde);
			if (!an) return;
			blatt.addEventListener('transitionend', uebergangEnde);
			// Falls transitionend ausbleibt (abgebrochen, unsichtbar)
			uebergangRueckfall = setTimeout(uebergangFertig, 1000);
		}
		/** @param {TransitionEvent} e */
		function uebergangEnde(e) {
			if (e.target === blatt && e.propertyName === 'transform') uebergangFertig();
		}
		/** Eigenen Inline-Übergang entfernen, ohne dass ein Übergang der App noch etwas bewegt */
		function uebergangFertig() {
			uebergangWarten(false);
			if (uebergang && blatt.style.transition === uebergang) {
				void blatt.offsetHeight;
				blatt.style.transition = '';
			}
			uebergang = '';
		}

		/** Steht noch ein Versatz von hier am Blatt? */
		const rest = () => gesetzt !== '' && blatt.style.transform === gesetzt;

		/** Ohne Gleiten zurück auf 0 (beim Schließen, Öffnen, Abbau) */
		function wegnehmen() {
			if (rest()) {
				uebergangWarten(false);
				uebergang = 'none';
				blatt.style.transition = uebergang;
				blatt.style.transform = '';
			}
			gesetzt = '';
			uebergangFertig();
		}

		/** @param {number} y */
		function beginnen(y) {
			// Ein neuer Zug beginnt: Was ein verlorener Zug hat stehen lassen, gleitet zurück
			if (!zeitgeber && rest()) setzen(0, true);
			startY = letzteY = y;
			letzteZeit = performance.now();
			spur = [{ y, t: letzteZeit }];
			zieht = false;
			entschieden = false;
		}

		/** @param {number} y */
		function bewegen(y) {
			const jetzt = performance.now();
			letzteY = y;
			letzteZeit = jetzt;
			spur.push({ y, t: jetzt });
			if (spur.length > 32) spur.splice(0, spur.length - 32);
			const dy = y - startY;
			if (!entschieden) {
				if (Math.abs(dy) < 8) return false;
				entschieden = true;
				zieht = dy > 0;
			}
			if (zieht) setzen(dy, false);
			return zieht;
		}

		/** Tempo beim Loslassen (px/ms): ziehen, halten, loslassen ergibt 0 */
		function tempo() {
			const jetzt = performance.now();
			const anfang = spur.find((p) => jetzt - p.t <= TEMPO_FENSTER);
			if (!anfang) return 0;
			return (letzteY - anfang.y) / Math.max(TEMPO_MINDEST, jetzt - anfang.t);
		}

		/** Zug abbrechen: zurückgleiten, nicht schließen */
		function abbrechen() {
			const zog = zieht;
			zieht = false;
			entschieden = true;
			fingerAktiv = false;
			fingerId = null;
			griffId = null;
			letzteZeit = 0;
			if (zog || (!zeitgeber && rest())) setzen(0, true);
		}

		function zu() {
			zeitgeber = undefined;
			o.schliessen();
			// Bleibt das Blatt (z. B. <dialog>), steht es beim nächsten Öffnen wieder oben
			wegnehmen();
		}

		function loslassen() {
			if (!zieht) return;
			zieht = false;
			const dy = letzteY - startY;
			const v = tempo();
			const weit = dy > Math.max(80, blatt.offsetHeight / 4) || (v > 0.6 && dy > 30);
			if (weit && !fest() && (o.darfZu?.() ?? true)) {
				setzen(blatt.offsetHeight, true);
				clearTimeout(zeitgeber);
				if (ohneBewegung()) zu();
				else zeitgeber = setTimeout(zu, 200);
			} else {
				setzen(0, true);
			}
		}

		function zuruecksetzenHier() {
			clearTimeout(zeitgeber);
			zeitgeber = undefined;
			zieht = false;
			entschieden = true;
			fingerAktiv = false;
			fingerId = null;
			griffId = null;
			letzteZeit = 0;
			wegnehmen();
		}
		zuruecksetzer.set(blatt, zuruecksetzenHier);

		// Am Griff: Zeigerereignisse (der Griff lässt den Browser nicht scrollen)
		const griff = o.griff() ?? null;
		/** @type {number | null} */
		let griffId = null;
		/** @param {PointerEvent} e */
		function griffRunter(e) {
			if (e.pointerType === 'mouse') return;
			e.preventDefault();
			// Zweiter Finger am Griff: abbrechen statt neu anfangen
			if (griffId !== null && griffId !== e.pointerId) return abbrechen();
			griffId = e.pointerId;
			try {
				griff?.setPointerCapture(e.pointerId);
			} catch {
				// nachgespielte Zeiger (Klicktests in WebKit) lassen sich nicht festhalten
			}
			beginnen(e.clientY);
		}
		/** @type {Event | null} */
		let zuletztZeiger = null;
		/** @param {PointerEvent} e */
		const griffBewegen = (e) => {
			if (e === zuletztZeiger) return;
			zuletztZeiger = e;
			if (e.pointerType !== 'mouse' && letzteZeit && e.pointerId === griffId) bewegen(e.clientY);
		};
		/** @param {PointerEvent} e */
		const griffHoch = (e) => {
			if (e.pointerId !== griffId) return;
			griffId = null;
			loslassen();
			letzteZeit = 0;
		};
		/**
		 * Griff verloren ohne Loslassen (pointercancel, lostpointercapture): abbrechen, wie
		 * touchcancel (nach pointerup ist hier nichts mehr offen)
		 * @param {PointerEvent} e
		 */
		const griffVerloren = (e) => {
			if (e.pointerId === griffId) abbrechen();
		};
		griff?.addEventListener('pointerdown', griffRunter);
		griff?.addEventListener('pointermove', griffBewegen);
		griff?.addEventListener('pointerup', griffHoch);
		griff?.addEventListener('pointercancel', griffVerloren);
		griff?.addEventListener('lostpointercapture', griffVerloren);
		// Fällt der Griff während des Zugs aus dem DOM, kommen Bewegen und Loslassen nur noch hier an
		document.addEventListener('pointermove', griffBewegen);
		document.addEventListener('pointerup', griffHoch);
		document.addEventListener('pointercancel', griffVerloren);

		// Sonst mit dem Finger, solange das Blatt oben steht
		const nicht = ['input, textarea, select, [contenteditable]', o.ausnahmen]
			.filter(Boolean)
			.join(', ');
		let fingerAktiv = false;
		/** @type {number | null} */
		let fingerId = null;
		/** Berührtes Element: touchmove/-end gehen immer dorthin, auch wenn es aus dem DOM fällt */
		/** @type {HTMLElement | null} */
		let fingerZiel = null;
		/** @type {Event | null} */
		let zuletzt = null;
		let fingerStartX = 0;

		function zielLoesen() {
			fingerZiel?.removeEventListener('touchmove', fingerBewegen);
			fingerZiel?.removeEventListener('touchend', fingerHoch);
			fingerZiel?.removeEventListener('touchcancel', fingerAbbruch);
			fingerZiel = null;
		}

		/** @param {TouchEvent} e */
		function fingerRunter(e) {
			// Auch SVG-Elemente; für die Typen genügt HTMLElement (gleiche Touch-Ereignisse)
			const ziel = /** @type {HTMLElement} */ (e.target);
			if (e.touches.length > 1) {
				// Zweiter Finger (auch während des Zugs am Griff): Zug abbrechen
				if (fingerAktiv || zieht || griffId !== null) abbrechen();
				fingerAktiv = false;
				zielLoesen();
				return;
			}
			zielLoesen();
			fingerAktiv = blatt.scrollTop <= 0 && !griff?.contains(ziel) && !ziel.closest(nicht);
			if (!fingerAktiv) {
				// Ein neuer Finger allein: kein Zug läuft mehr – Rest eines verlorenen Zugs weg
				if (griffId === null && !zeitgeber && rest()) setzen(0, true);
				return;
			}
			fingerId = e.touches[0].identifier;
			fingerStartX = e.touches[0].clientX;
			fingerZiel = ziel;
			if (ziel !== blatt) {
				ziel.addEventListener('touchmove', fingerBewegen, { passive: false });
				ziel.addEventListener('touchend', fingerHoch);
				ziel.addEventListener('touchcancel', fingerAbbruch);
			}
			beginnen(e.touches[0].clientY);
		}
		/** @param {TouchEvent} e */
		function fingerBewegen(e) {
			if (e === zuletzt || !fingerAktiv) return;
			zuletzt = e;
			if (e.touches.length > 1) return abbrechen();
			const t = [...e.touches].find((t) => t.identifier === fingerId);
			if (!t) return;
			if (bewegen(t.clientY)) e.preventDefault();
			else if (entschieden) fingerAktiv = false;
			else if (
				o.sofortHalten &&
				e.cancelable &&
				t.clientY - startY > Math.abs(t.clientX - fingerStartX)
			) {
				// Erste Pixel nach unten, Blatt ganz oben: Inhalt nicht als Gummiband mitziehen
				e.preventDefault();
			}
		}
		/** @param {TouchEvent} e */
		const meinFinger = (e) => [...e.changedTouches].some((t) => t.identifier === fingerId);
		/** @param {TouchEvent} e */
		function fingerHoch(e) {
			if (e === zuletzt) return;
			zuletzt = e;
			if (fingerAktiv && !meinFinger(e)) return;
			if (fingerAktiv) loslassen();
			fingerAktiv = false;
			fingerId = null;
			zielLoesen();
		}
		/** @param {TouchEvent} e */
		function fingerAbbruch(e) {
			if (e === zuletzt) return;
			zuletzt = e;
			if (fingerAktiv && meinFinger(e)) abbrechen();
			else if (!fingerAktiv) return;
			zielLoesen();
		}
		blatt.addEventListener('touchstart', fingerRunter, { passive: true });
		blatt.addEventListener('touchmove', fingerBewegen, { passive: false });
		blatt.addEventListener('touchend', fingerHoch);
		blatt.addEventListener('touchcancel', fingerAbbruch);
		// Falls das Ende nicht am Blatt ankommt
		document.addEventListener('touchend', fingerHoch);
		document.addEventListener('touchcancel', fingerAbbruch);

		// Im <dialog>: Schließen und (erneutes) Öffnen stellen das Blatt wieder oben hin. Wurde es
		// während des Hinausgleitens anders geschlossen, schließt der Zeitgeber gleich jetzt (nicht
		// erst ein neu geöffnetes Blatt); ist es schon wieder offen, entfällt er.
		const dialog = blatt instanceof HTMLDialogElement ? blatt : blatt.closest('dialog');
		const offenGeaendert = () => {
			if (!dialog) return;
			if (zeitgeber) {
				clearTimeout(zeitgeber);
				if (dialog.open) zuruecksetzenHier();
				else zu();
				return;
			}
			abbrechen();
			wegnehmen();
		};
		const beobachter = dialog ? new MutationObserver(offenGeaendert) : null;
		beobachter?.observe(/** @type {HTMLDialogElement} */ (dialog), {
			attributes: true,
			attributeFilter: ['open']
		});

		return () => {
			// Noch nicht gemeldetes Schließen/Öffnen zuerst (erneut geöffnet: Zeitgeber entfällt)
			if (beobachter?.takeRecords().length) offenGeaendert();
			beobachter?.disconnect();
			// Abbau während des Hinausgleitens: wie bisher schließen, nur eben gleich
			if (zeitgeber) {
				clearTimeout(zeitgeber);
				zu();
			}
			zuruecksetzenHier();
			uebergangWarten(false);
			if (zuruecksetzer.get(blatt) === zuruecksetzenHier) zuruecksetzer.delete(blatt);
			zielLoesen();
			griff?.removeEventListener('pointerdown', griffRunter);
			griff?.removeEventListener('pointermove', griffBewegen);
			griff?.removeEventListener('pointerup', griffHoch);
			griff?.removeEventListener('pointercancel', griffVerloren);
			document.removeEventListener('pointermove', griffBewegen);
			document.removeEventListener('pointerup', griffHoch);
			document.removeEventListener('pointercancel', griffVerloren);
			griff?.removeEventListener('lostpointercapture', griffVerloren);
			blatt.removeEventListener('touchstart', fingerRunter);
			blatt.removeEventListener('touchmove', fingerBewegen);
			blatt.removeEventListener('touchend', fingerHoch);
			blatt.removeEventListener('touchcancel', fingerAbbruch);
			document.removeEventListener('touchend', fingerHoch);
			document.removeEventListener('touchcancel', fingerAbbruch);
		};
	};
}
