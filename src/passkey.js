// Mit Passkey anmelden (aus der Reise-App): was der Browser kann, Optionen vorab, der Aufruf direkt im
// Tippen, Fehler in Worten. Ohne Paket und ohne Wissen über den Server – die App sendet selbst (`senden`)
// und übernimmt die Anmeldung selbst (`uebernehmen`). Nur Anmelden; angelegt wird ein Passkey woanders.
//
// Safari verlangt für get() ein direktes Tippen: Die Optionen (Challenge) liegen deshalb schon bereit, und
// `tippen` ruft get() ohne ein await davor.

/** Eine Challenge gilt beim Server 5 Minuten – nach 4 Minuten neu holen */
export const OPTIONEN_MS = 4 * 60 * 1000;
/** So lange wartet das Formular höchstens auf die Antwort des Geräts, ob es Passkeys kann */
export const GERAET_FRAGEN_MS = 200;
/** Nach einem Fehlversuch höchstens so lange auf die neue Challenge warten, dann kommt die Meldung */
export const NEUE_CHALLENGE_MS = 2000;
/** So lange nach dem Loslassen kann der Klick noch kommen: Bis dahin rückt nichts */
const KLICK_KOMMT_MS = 300;

/** @typedef {import('./passkey').PasskeyBrowser} PasskeyBrowser */

/** @param {PasskeyBrowser} w @returns {any} */
const statik = (w) => (typeof w.PublicKeyCredential === 'function' ? w.PublicKeyCredential : null);

/**
 * Kann dieses Gerät mit Passkey anmelden (Gesicht, Finger oder Gerätecode)? Gefragt wird die Fähigkeit, nie
 * der Name des Geräts.
 * @param {PasskeyBrowser} [w]
 */
export async function passkeyMoeglich(w = globalThis) {
	const p = statik(w);
	if (
		typeof p?.parseRequestOptionsFromJSON !== 'function' ||
		typeof p.isUserVerifyingPlatformAuthenticatorAvailable !== 'function' ||
		!w.navigator?.credentials
	)
		return false;
	try {
		return (await p.isUserVerifyingPlatformAuthenticatorAvailable()) === true;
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
export function passkeyAnmeldung({ senden, stand, w = globalThis }) {
	/** @type {import('./passkey').PasskeyStand} */
	let jetzt = { gefragt: false, zeigen: false, bereit: false, laeuft: false };
	/** @type {{ json: unknown, geholt: number } | null} */
	let optionen = null;
	let aus = false;
	let finger = false;
	let wegDanach = false;
	/** Beendet die Abfrage des Geräts, wenn das Formular verschwindet */
	let abfrage = new AbortController();

	/** @param {Partial<import('./passkey').PasskeyStand>} neu */
	function setzen(neu) {
		if (!aus) stand((jetzt = { ...jetzt, ...neu }));
	}

	/** Der Knopf geht, aber nicht unter dem Finger: Darunter rückte alles nach, und der Klick träfe nichts */
	function weg() {
		if (finger) wegDanach = true;
		else setzen({ zeigen: false });
	}

	async function holen(erstes = false) {
		try {
			const json = await senden('optionen-anmelden', {});
			// Leere oder fremde Antwort (kein solcher Weg): wie nicht eingerichtet
			if (typeof json?.challenge !== 'string') throw Object.assign(new Error(), { status: 503 });
			optionen = { json, geholt: Date.now() };
			setzen({ bereit: true });
		} catch (e) {
			optionen = null;
			// Der Server kann es nicht, oder gleich beim ersten Mal keine Antwort: mit Passwort. Fehlt später nur
			// kurz das Netz (App kommt gerade nach vorn), bleibt der Knopf; Tippen holt dann neue Optionen.
			const status = /** @type {{ status?: unknown } | null} */ (e)?.status;
			if (erstes || status === 503 || status === 404) weg();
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
					if (wegDanach) setzen({ zeigen: false });
					wegDanach = false;
				}, KLICK_KOMMT_MS);
			};
			const d = w.document;
			d?.addEventListener('pointerdown', auf, true);
			d?.addEventListener('pointerup', ab, true);
			d?.addEventListener('pointercancel', ab, true);
			const gefragt = passkeyMoeglich(w).then((kann) => {
				// Antwortet das Gerät zu spät, steht das Formular schon: Der Knopf käme darüber und schöbe es weg
				if (aus || !kann || jetzt.gefragt) return;
				// Steht gleich da, gesperrt bis zur Antwort des Servers
				setzen({ gefragt: true, zeigen: true });
				void holen(true);
				uhr = setInterval(() => void holen(), OPTIONEN_MS);
			});
			void mitFrist(gefragt, GERAET_FRAGEN_MS).then(() => {
				if (!jetzt.gefragt) setzen({ gefragt: true });
			});
			return () => {
				aus = true;
				abfrage.abort();
				clearInterval(uhr);
				clearTimeout(loslassen);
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
			if (!o || Date.now() - o.geholt >= OPTIONEN_MS) {
				void holen();
				return { art: 'fehler', text: 'Bitte gleich noch einmal tippen.' };
			}
			try {
				// Kein await vor get(): nur direkt beim Tippen
				abfrage = new AbortController();
				const anfrage = w.navigator?.credentials?.get({
					signal: abfrage.signal,
					publicKey: statik(w).parseRequestOptionsFromJSON(o.json)
				});
				setzen({ laeuft: true });
				const passkey = /** @type {{ toJSON(): unknown } | null} */ (await anfrage);
				if (!passkey) throw Object.assign(new Error(), { name: 'NotAllowedError' });
				await uebernehmen(await senden('anmelden', { antwort: passkey.toJSON() }));
				return { art: 'angemeldet' };
			} catch (e) {
				// Erst die neue Challenge, dann die Meldung – wer gleich wieder tippt, kommt durch
				if (!aus) await mitFrist(holen(), NEUE_CHALLENGE_MS);
				return abgebrochen(e) ? { art: 'abgebrochen' } : { art: 'fehler', text: passkeyFehler(e) };
			} finally {
				setzen({ laeuft: false });
			}
		}
	};
}
