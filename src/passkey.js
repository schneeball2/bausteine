// Mit Passkey anmelden (aus der Reise-App): was der Browser kann, Optionen vorab, der Aufruf direkt im
// Tippen, Fehler in Worten. Ohne Paket und ohne Wissen über den Server – die App sendet selbst (`senden`)
// und übernimmt die Anmeldung selbst (`uebernehmen`). Nur Anmelden; anlegen: passkey-einrichten.js.
//
// Safari verlangt für get() ein direktes Tippen: Die Optionen (Challenge) liegen deshalb schon bereit, und
// `tippen` ruft get() ohne ein await davor.
//
// Mit `vorschlag` bietet der Browser den Passkey zusätzlich im Feld an (Autofill, „conditional mediation“).
// Diese Abfrage wartet still, bis jemand dort wählt. Es läuft immer nur eine: `tippen`, `ruhen` und das Ende
// des Formulars brechen die wartende ab. Beide Wege teilen sich eine Challenge: Verbraucht ist sie erst, wenn
// eine Antwort an den Server geht, und eine abgebrochene Abfrage sendet nichts.

/** Eine Challenge gilt beim Server 5 Minuten – nach 4 Minuten neu holen */
export const OPTIONEN_MS = 4 * 60 * 1000;
/** So lange nimmt der Server eine Challenge an */
const CHALLENGE_MS = 5 * 60 * 1000;
/** Neue Optionen kamen nicht (Netz weg): So bald noch einmal, dann ist die alte Challenge noch gültig */
const NOCHMAL_MS = 30 * 1000;
/** Endet die wartende Abfrage schneller, hat niemand abgebrochen: nicht gleich wieder beginnen (Schleife) */
const SOFORT_ZU_ENDE_MS = 1000;
/**
 * So lange wartet das Formular höchstens auf die Antwort des Geräts, ob es Passkeys kann. Danach steht es da, mit
 * dem Knopf gesperrt auf seinem Platz: Kommt das Ja später, rückt nichts mehr
 */
export const GERAET_FRAGEN_MS = 200;
/** So lange hält der gesperrte Knopf den Platz frei. Ein Ja danach zählt noch, der Knopf kommt nur dazu, wenn niemand tippt oder schreibt */
export const PLATZ_HALTEN_MS = 3000;
/** Nach einem Fehlversuch höchstens so lange auf die neue Challenge warten, dann kommt die Meldung */
export const NEUE_CHALLENGE_MS = 2000;
/** So lange nach dem Loslassen kann der Klick noch kommen: Bis dahin rückt nichts */
const KLICK_KOMMT_MS = 300;

/** @typedef {import('./passkey').PasskeyBrowser} PasskeyBrowser */

/** @param {PasskeyBrowser} w @returns {any} */
const statik = (w) => (typeof w.PublicKeyCredential === 'function' ? w.PublicKeyCredential : null);

/** Hat der Browser alles, was es zum Anmelden braucht? Das Gerät ist damit noch nicht gefragt @param {PasskeyBrowser} w */
function browserKann(w) {
	const p = statik(w);
	return (
		typeof p?.parseRequestOptionsFromJSON === 'function' &&
		typeof p.isUserVerifyingPlatformAuthenticatorAvailable === 'function' &&
		!!w.navigator?.credentials
	);
}

/**
 * Kann dieses Gerät mit Passkey anmelden (Gesicht, Finger oder Gerätecode)? Gefragt wird die Fähigkeit, nie
 * der Name des Geräts.
 * @param {PasskeyBrowser} [w]
 */
export async function passkeyMoeglich(w = globalThis) {
	if (!browserKann(w)) return false;
	try {
		return (await statik(w).isUserVerifyingPlatformAuthenticatorAvailable()) === true;
	} catch {
		return false;
	}
}

/** Kann der Browser Passkeys im Feld vorschlagen? @param {PasskeyBrowser} w */
async function vorschlagMoeglich(w) {
	try {
		return (await statik(w)?.isConditionalMediationAvailable?.()) === true;
	} catch {
		return false;
	}
}

/** @param {unknown} e */
export function abgebrochen(e) {
	const name = /** @type {{ name?: unknown } | null} */ (e)?.name;
	return name === 'NotAllowedError' || name === 'AbortError';
}

/** @param {unknown} e */
export function passkeyFehler(e) {
	const { status, message } = /** @type {{ status?: unknown, message?: unknown }} */ (e ?? {});
	if (status === 0) return 'Keine Verbindung zum Server. Ist das Gerät online?';
	if (status === 429) return 'Zu viele Versuche. Bitte eine Minute warten.';
	if (
		(status === 400 || status === 403 || status === 503) &&
		typeof message === 'string' &&
		message
	)
		return message;
	return 'Das hat nicht geklappt. Bitte noch einmal versuchen.';
}

/** @param {Promise<unknown>} versprechen @param {number} ms */
const mitFrist = (versprechen, ms) =>
	Promise.race([versprechen, new Promise((ok) => setTimeout(ok, ms))]);

/** @type {typeof import('./passkey').passkeyAnmeldung} */
export function passkeyAnmeldung({ senden, stand, vorschlag, w = globalThis }) {
	/** @type {import('./passkey').PasskeyStand} */
	let jetzt = { gefragt: false, zeigen: false, bereit: false, laeuft: false };
	/** @type {{ json: unknown, geholt: number } | null} */
	let optionen = null;
	let aus = false;
	let finger = false;
	/** Knopf zeigen oder nicht, sobald nichts mehr unter dem Finger rückt @type {boolean | null} */
	let danach = null;
	/** Beendet die Abfrage des Geräts, wenn das Formular verschwindet */
	let abfrage = new AbortController();
	/** Die wartende Abfrage (Vorschlag im Feld) @type {{ steuer: AbortController, optionen: object } | null} */
	let wartend = null;
	let kannVorschlagen = false;
	let ruht = false;
	let angemeldet = false;
	/** @type {ReturnType<typeof setTimeout> | undefined} */
	let nochmal;

	/** @param {{ geholt: number } | null} o @param {number} ms */
	const juenger = (o, ms) => !!o && Date.now() - o.geholt < ms;

	/** @param {Partial<import('./passkey').PasskeyStand>} neu */
	function setzen(neu) {
		if (!aus) stand((jetzt = { ...jetzt, ...neu }));
	}

	/** Schreibt gerade jemand in einem Feld? */
	const tippt = () => !!w.document?.activeElement?.matches?.('input, textarea');

	/**
	 * Der Knopf kommt oder geht, aber nicht unter dem Finger: Darunter rückte alles, und der Klick träfe nichts.
	 * Auch nicht, solange jemand in einem Feld schreibt; muss er gehen, ist er bis dahin gesperrt
	 * @param {boolean} zeigen
	 */
	function knopf(zeigen) {
		danach = null;
		if (jetzt.zeigen === zeigen) return;
		if (finger || tippt()) {
			danach = zeigen;
			if (!zeigen) setzen({ bereit: false });
		} else setzen({ zeigen });
	}
	const nachholen = () => {
		if (danach !== null) knopf(danach);
	};

	function wartenEnde() {
		const w = wartend;
		wartend = null;
		w?.steuer.abort();
	}

	/** Im Feld vorschlagen, wenn nichts anderes läuft; mit neuen Optionen löst die neue Abfrage die alte ab */
	function warten() {
		const o = optionen;
		if (!vorschlag || !kannVorschlagen || aus || ruht || angemeldet || jetzt.laeuft) return;
		if (!o || !juenger(o, OPTIONEN_MS) || wartend?.optionen === o) return;
		wartenEnde();
		const diese = (wartend = { steuer: new AbortController(), optionen: o });
		const seit = Date.now();
		const zuEnde = () => {
			if (wartend !== diese) return;
			wartend = null;
			// Weggewischt: Der Vorschlag soll gleich wieder da sein, die Challenge ist unverbraucht
			if (Date.now() - seit >= SOFORT_ZU_ENDE_MS) warten();
		};
		/** @type {Promise<unknown> | undefined} */
		let anfrage;
		try {
			anfrage = w.navigator?.credentials?.get({
				mediation: 'conditional',
				signal: diese.steuer.signal,
				publicKey: statik(w).parseRequestOptionsFromJSON(o.json)
			});
		} catch {
			// wie ohne Vorschlag
		}
		Promise.resolve(anfrage).then((passkey) => {
			// Inzwischen abgebrochen: Nichts davon geht an den Server
			if (wartend !== diese) return;
			if (!passkey) return zuEnde();
			wartend = null;
			optionen = null;
			if (!juenger(o, CHALLENGE_MS)) {
				void holen();
				vorschlag.ergebnis({ art: 'fehler', text: 'Bitte gleich noch einmal versuchen.' });
				return;
			}
			setzen({ laeuft: true });
			void abschliessen(passkey, vorschlag.uebernehmen).then(vorschlag.ergebnis);
		}, zuEnde);
	}

	/**
	 * Nach get(), für beide Wege: an den Server, dann übernimmt die App
	 * @param {unknown} anfrage @param {(antwort: any) => void | Promise<void>} uebernehmen
	 * @returns {Promise<import('./passkey').PasskeyErgebnis>}
	 */
	async function abschliessen(anfrage, uebernehmen) {
		try {
			const passkey = /** @type {{ toJSON(): unknown } | null} */ (await anfrage);
			if (!passkey) throw Object.assign(new Error(), { name: 'NotAllowedError' });
			const antwort = await senden('anmelden', { antwort: passkey.toJSON() });
			// Das Formular ist inzwischen weg: Vielleicht ist längst jemand anderes angemeldet
			if (aus) return { art: 'abgebrochen' };
			await uebernehmen(antwort);
			angemeldet = true;
			return { art: 'angemeldet' };
		} catch (e) {
			// Erst die neue Challenge, dann die Meldung – wer gleich wieder tippt, kommt durch
			if (!aus) await mitFrist(holen(), NEUE_CHALLENGE_MS);
			return abgebrochen(e) ? { art: 'abgebrochen' } : { art: 'fehler', text: passkeyFehler(e) };
		} finally {
			setzen({ laeuft: false });
			warten();
		}
	}

	async function holen(erstes = false) {
		clearTimeout(nochmal);
		const geholt = Date.now();
		try {
			const json = await senden('optionen-anmelden', {});
			// Leere oder fremde Antwort (kein solcher Weg): wie nicht eingerichtet
			if (typeof json?.challenge !== 'string') throw Object.assign(new Error(), { status: 503 });
			optionen = { json, geholt };
			// Geht der Knopf gleich, bleibt er gesperrt
			setzen({ bereit: danach !== false });
			warten();
		} catch (e) {
			optionen = null;
			// Der Server kann es nicht, oder gleich beim ersten Mal keine Antwort: mit Passwort. Fehlt später nur
			// kurz das Netz (App kommt gerade nach vorn), bleibt der Knopf; Tippen holt dann neue Optionen.
			const status = /** @type {{ status?: unknown } | null} */ (e)?.status;
			const nie = status === 503 || status === 404;
			if (erstes || nie) knopf(false);
			if (nie) wartenEnde();
			else if (vorschlag && !aus) nochmal = setTimeout(() => void holen(), NOCHMAL_MS);
		}
	}

	return {
		starten() {
			aus = false;
			/** @type {ReturnType<typeof setInterval> | undefined} */
			let uhr;
			/** @type {ReturnType<typeof setTimeout> | undefined} */
			let loslassen;
			const auf = () => {
				clearTimeout(loslassen);
				finger = true;
			};
			const ab = () => {
				clearTimeout(loslassen);
				loslassen = setTimeout(() => {
					finger = false;
					nachholen();
				}, KLICK_KOMMT_MS);
			};
			/** @type {ReturnType<typeof setTimeout> | undefined} */
			let feld;
			// Tastatur zu, ohne die Seite zu berühren
			const verlassen = () => {
				clearTimeout(feld);
				feld = setTimeout(nachholen, KLICK_KOMMT_MS);
			};
			/** Das Gerät kann es, der Server ist gefragt */
			let serverGefragt = false;
			const d = w.document;
			// Im Hintergrund stehen die Uhren: Zurück in der App ist die Challenge vielleicht abgelaufen
			const wieder = () => {
				if (d?.visibilityState !== 'visible' || !(danach ?? jetzt.zeigen) || jetzt.laeuft) return;
				// Noch keine Antwort vom Gerät: Der gesperrte Knopf hält nur den Platz
				if (!serverGefragt) return;
				// Der Browser kann die wartende Abfrage im Hintergrund beendet haben
				if (juenger(optionen, OPTIONEN_MS)) warten();
				else void holen();
			};
			if (vorschlag) d?.addEventListener('visibilitychange', wieder);
			d?.addEventListener('pointerdown', auf, true);
			d?.addEventListener('pointerup', ab, true);
			d?.addEventListener('pointercancel', ab, true);
			d?.addEventListener('focusout', verlassen, true);
			let beantwortet = false;
			/** @type {ReturnType<typeof setTimeout> | undefined} */
			let platz;
			const gefragt = passkeyMoeglich(w).then((ja) => {
				if (aus) return;
				clearTimeout(platz);
				if (!ja) return knopf(false);
				// Steht gleich da, gesperrt bis zur Antwort des Servers. Steht das Formular schon ohne ihn: wenn niemand tippt
				if (jetzt.gefragt) knopf(true);
				else setzen({ gefragt: true, zeigen: true });
				serverGefragt = true;
				void holen(true);
				uhr = setInterval(() => void holen(), OPTIONEN_MS);
				if (vorschlag)
					void vorschlagMoeglich(w).then((geht) => {
						kannVorschlagen = geht;
						warten();
					});
			});
			void gefragt.then(() => (beantwortet = true));
			void mitFrist(gefragt, GERAET_FRAGEN_MS).then(() => {
				if (aus || jetzt.gefragt) return;
				const haelt = !beantwortet && browserKann(w);
				setzen({ gefragt: true, zeigen: haelt });
				if (haelt) platz = setTimeout(() => knopf(false), PLATZ_HALTEN_MS - GERAET_FRAGEN_MS);
			});
			return () => {
				aus = true;
				abfrage.abort();
				wartenEnde();
				clearTimeout(nochmal);
				clearInterval(uhr);
				d?.removeEventListener('visibilitychange', wieder);
				clearTimeout(loslassen);
				clearTimeout(feld);
				clearTimeout(platz);
				d?.removeEventListener('focusout', verlassen, true);
				d?.removeEventListener('pointerdown', auf, true);
				d?.removeEventListener('pointerup', ab, true);
				d?.removeEventListener('pointercancel', ab, true);
			};
		},

		async tippen(uebernehmen) {
			if (jetzt.laeuft) return { art: 'laeuft' };
			const o = optionen;
			// Eine Challenge gilt einmal
			optionen = null;
			if (!o || !juenger(o, OPTIONEN_MS)) {
				void holen();
				return { art: 'fehler', text: 'Bitte gleich noch einmal tippen.' };
			}
			// Nie zwei Abfragen: erst die wartende beenden, im selben Tippen dann diese
			wartenEnde();
			/** @type {Promise<unknown> | undefined} */
			let anfrage;
			try {
				// Kein await vor get(): nur direkt beim Tippen
				abfrage = new AbortController();
				anfrage = w.navigator?.credentials?.get({
					signal: abfrage.signal,
					publicKey: statik(w).parseRequestOptionsFromJSON(o.json)
				});
			} catch (e) {
				anfrage = Promise.reject(e);
			}
			setzen({ laeuft: true });
			return abschliessen(anfrage, uebernehmen);
		},

		ruhen(an) {
			ruht = an;
			if (an) wartenEnde();
			else warten();
		}
	};
}
