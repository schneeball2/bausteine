// Passkeys einrichten: anlegen, auflisten, entfernen – für Apps, deren Konto auf einem anderen Server liegt.
// Ohne Paket und ohne Wissen über die Adresse; die App sendet selbst (`senden`).
//
// Der Server verlangt eine frische Anmeldung mit Passwort und Code. Als Beleg gibt er der App eine Kennung.
// Sie bleibt hier im Speicher der Seite: nie in localStorage, sessionStorage, Adressen oder Meldungen. Gemerkt
// wird auf dem Gerät nur, ob schon gefragt wurde und welcher Passkey von hier stammt.
//
// Safari verlangt für create() ein direktes Tippen: Die Optionen liegen deshalb schon bereit, und
// `hinzufuegen` ruft create() ohne ein await davor.
import { OPTIONEN_MS, abgebrochen, passkeyFehler, passkeyMoeglich } from './passkey.js';

/** Die Kennung gilt beim Server 15 Minuten – hier mit einer Minute Luft */
export const EINRICHTEN_MS = 14 * 60 * 1000;
/** Kommt die Frage nach dem Anmelden später, schaut man schon in die App: dann nicht mehr dazwischen */
export const ANGEBOT_MS = 5000;

/** @typedef {import('./passkey-einrichten').EinrichtenBrowser} EinrichtenBrowser */
/** @typedef {import('./passkey-einrichten').PasskeyEintrag} PasskeyEintrag */

/** @param {EinrichtenBrowser} w @returns {any} */
const statik = (w) => (typeof w.PublicKeyCredential === 'function' ? w.PublicKeyCredential : null);

/** Kann dieses Gerät einen Passkey anlegen? @param {EinrichtenBrowser} [w] */
export async function anlegenMoeglich(w = globalThis) {
	return (
		typeof statik(w)?.parseCreationOptionsFromJSON === 'function' && (await passkeyMoeglich(w))
	);
}

/** @type {typeof import('./passkey-einrichten').geraetName} */
export function geraetName(ua, beruehrpunkte = 0, plattform = '') {
	if (/iPad/.test(ua) || /iPad/.test(plattform)) return 'iPad';
	if (/iPhone/.test(ua) || /iPhone/.test(plattform)) return 'iPhone';
	// iPadOS meldet sich als Mac mit Touch
	if ((/Macintosh/.test(ua) || /^Mac/.test(plattform)) && beruehrpunkte > 1) return 'iPad';
	return 'Gerät';
}

/** @type {typeof import('./passkey-einrichten').passkeyName} */
export function passkeyName(geraet, tag) {
	const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(tag);
	return m ? `${geraet} · ${m[2]}.${m[1]}.` : geraet;
}

/** @type {typeof import('./passkey-einrichten').benutztText} */
export function benutztText(zuletzt, jetzt = Date.now()) {
	const tag = new Date(String(zuletzt).replace(' ', 'T'));
	if (!zuletzt || Number.isNaN(tag.getTime())) return 'noch nicht benutzt';
	/** @param {Date} d */
	const nummer = (d) =>
		Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
	const vor = nummer(new Date(jetzt)) - nummer(tag);
	if (vor <= 0) return 'zuletzt heute';
	if (vor === 1) return 'zuletzt gestern';
	const jahr = tag.getFullYear() === new Date(jetzt).getFullYear() ? '' : tag.getFullYear();
	return `zuletzt ${tag.getDate()}.${tag.getMonth() + 1}.${jahr}`;
}

/** @param {unknown} e */
const schonDa = (e) => /** @type {{ name?: unknown } | null} */ (e)?.name === 'InvalidStateError';

/** Fehler in Worten @param {unknown} e */
export function einrichtenFehler(e) {
	return schonDa(e)
		? 'Dieses Gerät hat schon einen Passkey für dieses Konto.'
		: // Eigener Satz: Der von PocketBase ist englisch
			statusVon(e) === 401
			? 'Die Anmeldung gilt nicht mehr. Bitte neu anmelden.'
			: passkeyFehler(e);
}

/** @param {unknown} e */
const statusVon = (e) => /** @type {{ status?: unknown } | null} */ (e)?.status;

/**
 * Dem Schlüsselbund sagen, dass es den Passkey beim Server nicht gibt (Safari 26+) – nur eine Hilfe
 * @param {EinrichtenBrowser} w @param {string} rpId @param {string} credentialId
 */
export async function passkeyVergessen(w, rpId, credentialId) {
	const p = statik(w);
	if (!rpId || !credentialId || typeof p?.signalUnknownCredential !== 'function') return;
	try {
		await p.signalUnknownCredential({ rpId, credentialId });
	} catch {
		// Entfernt ist er beim Server ohnehin
	}
}

function lokal() {
	try {
		return typeof localStorage === 'undefined' ? null : localStorage;
	} catch {
		return null;
	}
}

/** @type {typeof import('./passkey-einrichten').passkeyEinrichten} */
export function passkeyEinrichten({ senden, praefix, tag, w = globalThis, speicher = lokal() }) {
	/** Nur hier, nie auf dem Gerät gespeichert @type {{ kennung: string, konto: string, zeit: number, angelegt: boolean } | null} */
	let frisch = null;
	/** @type {{ json: unknown, geholt: number } | null} */
	let optionen = null;
	/** @type {AbortController | null} */
	let abfrage = null;
	let rpId = '';
	/** Neu, sobald alte Optionen nicht mehr stimmen: Dann zählt auch eine Antwort nicht, die noch unterwegs ist */
	let runde = 0;
	/** Gesendet, aber keine klare Antwort: Vielleicht ist dieser Passkey angelegt (credential_id) */
	let unklar = '';
	/** Warum es zuletzt keine Optionen gab (z. B. „Schon genug Passkeys“) @type {unknown} */
	let grund = null;

	const HIER = `${praefix}-passkey-hier`;
	/** @param {string} konto */
	const angebot = (konto) => `${praefix}-passkey-angebot-${konto}`;

	/** @param {string} schluessel */
	function lesen(schluessel) {
		try {
			return speicher?.getItem(schluessel) ?? '';
		} catch {
			return '';
		}
	}
	/** @param {string} schluessel @param {string} wert */
	function schreiben(schluessel, wert) {
		try {
			speicher?.setItem(schluessel, wert);
		} catch {
			// gesperrt
		}
	}

	const gueltig = () => (frisch && Date.now() - frisch.zeit < EINRICHTEN_MS ? frisch : null);
	const bereit = () => !!gueltig() && !!optionen && Date.now() - optionen.geholt < OPTIONEN_MS;

	function vergessen() {
		frisch = null;
		optionen = null;
		unklar = '';
		abfrage?.abort();
		abfrage = null;
	}

	/** Mit der Kennung; lehnt der Server sie ab, ist sie weg @param {'liste' | 'optionen' | 'anlegen' | 'entfernen'} weg @param {object} [koerper] */
	async function mitKennung(weg, koerper = {}) {
		const f = gueltig();
		if (!f) throw Object.assign(new Error('Bitte neu anmelden.'), { status: 401 });
		try {
			return await senden(weg, { kennung: f.kennung, ...koerper });
		} catch (e) {
			if (statusVon(e) === 401 && frisch === f) vergessen();
			throw e;
		}
	}

	async function moeglich() {
		if (!(await anlegenMoeglich(w))) return false;
		try {
			const e = await senden('verfuegbar', {});
			// Ein Server ohne diese Wege antwortet mit 404 oder etwas Fremdem
			if (e?.verfuegbar !== true) return false;
			rpId = typeof e.rpId === 'string' ? e.rpId : '';
			return true;
		} catch {
			return false;
		}
	}

	async function vorbereiten() {
		const f = gueltig();
		if (!f || f.angelegt) return false;
		if (bereit()) return true;
		const diese = runde;
		const geholt = Date.now();
		try {
			const json = await mitKennung('optionen');
			// Inzwischen vergessen, ein anderes Konto oder etwas entfernt
			if (frisch !== f || runde !== diese || typeof json?.challenge !== 'string') return false;
			optionen = { json, geholt };
			grund = null;
			return true;
		} catch (e) {
			grund = e;
			return false;
		}
	}

	/** @returns {Promise<PasskeyEintrag[]>} */
	async function liste() {
		const f = frisch;
		const { passkeys } = await mitKennung('liste');
		if (frisch !== f) throw Object.assign(new Error('Bitte neu anmelden.'), { status: 401 });
		return passkeys;
	}

	/** Der Schlüsselbund soll ihn vergessen; `rpId` kennt nur, wer schon `moeglich` gefragt hat @param {string} credentialId */
	async function geraetVergisst(credentialId) {
		if (!rpId) await moeglich();
		await passkeyVergessen(w, rpId, credentialId);
	}

	/** @param {{ konto: string, angelegt: boolean }} f @param {{ id: string, name: string, credential_id: string }} neu */
	function angelegt(f, { id, name, credential_id }) {
		f.angelegt = true;
		unklar = '';
		optionen = null;
		schreiben(HIER, String(credential_id));
		schreiben(angebot(f.konto), '1');
		return /** @type {const} */ ({ art: 'hinzugefuegt', neu: { id, name, credential_id } });
	}

	/** Kam der unklare doch an? Dann ist er da; `null`: nein. Wirft, wenn der Server wieder nicht antwortet */
	async function nachsehen() {
		const f = frisch;
		const da = (await liste()).find((p) => p.credential_id === unklar);
		return f && da ? angelegt(f, da) : null;
	}

	/** @type {import('./passkey-einrichten').PasskeyEinrichten['gefragt']} */
	const gefragt = (konto) => lesen(angebot(konto)) === '1';

	return {
		merken(kennung, konto) {
			vergessen();
			if (typeof kennung === 'string' && /^[A-Za-z0-9_-]{43}$/.test(kennung) && konto)
				frisch = { kennung, konto, zeit: Date.now(), angelegt: false };
			return !!frisch;
		},
		vergessen,
		konto: () => gueltig()?.konto ?? '',
		kannHinzufuegen: () => !!gueltig() && !frisch?.angelegt,
		moeglich,
		vorbereiten,
		liste,
		gefragt,
		hier: () => lesen(HIER),

		angebotMerken(konto) {
			schreiben(angebot(konto), '1');
			return gefragt(konto);
		},

		async angebotPruefen() {
			const f = gueltig();
			if (!f || gefragt(f.konto)) return false;
			const seit = Date.now();
			try {
				if (!(await moeglich())) return false;
				const [alle, da] = await Promise.all([liste(), vorbereiten()]);
				const hier = lesen(HIER);
				return (
					da &&
					frisch === f &&
					Date.now() - seit < ANGEBOT_MS &&
					!alle.some((p) => p.credential_id === hier)
				);
			} catch {
				return false;
			}
		},

		wachhalten() {
			const d = w.document;
			const auffrischen = () => {
				if (d?.visibilityState !== 'hidden') void vorbereiten();
			};
			const uhr = setInterval(auffrischen, OPTIONEN_MS);
			d?.addEventListener('visibilitychange', auffrischen);
			return () => {
				clearInterval(uhr);
				d?.removeEventListener('visibilitychange', auffrischen);
			};
		},

		async hinzufuegen() {
			if (abfrage) return { art: 'laeuft' };
			const f = gueltig();
			if (!f || f.angelegt) return { art: 'anmelden' };
			if (unklar) {
				const war = unklar;
				try {
					const da = await nachsehen();
					if (da) return da;
				} catch (e) {
					return gueltig() ? { art: 'fehler', text: einrichtenFehler(e) } : { art: 'anmelden' };
				}
				unklar = '';
				await geraetVergisst(war);
			}
			const o = optionen;
			if (!o || !bereit()) {
				if (await vorbereiten()) return { art: 'fehler', text: 'Bitte gleich noch einmal tippen.' };
				return gueltig() ? { art: 'fehler', text: einrichtenFehler(grund) } : { art: 'anmelden' };
			}
			const diese = (abfrage = new AbortController());
			let kennung = '';
			let gesendet = false;
			try {
				// Kein await vor create(): nur direkt beim Tippen
				const anfrage = w.navigator?.credentials?.create({
					signal: diese.signal,
					publicKey: statik(w).parseCreationOptionsFromJSON(o.json)
				});
				const passkey = /** @type {{ id?: unknown, toJSON(): unknown } | null | undefined} */ (
					await anfrage
				);
				if (!passkey) throw Object.assign(new Error(), { name: 'NotAllowedError' });
				kennung = String(passkey.id ?? '');
				// Zugemacht, anderes Konto: Der Server erfährt davon nichts
				if (frisch !== f) {
					await geraetVergisst(kennung);
					return { art: 'abgebrochen' };
				}
				// Eine Challenge gilt einmal
				optionen = null;
				gesendet = true;
				const { userAgent = '', maxTouchPoints = 0, platform = '' } = w.navigator ?? {};
				const name = passkeyName(geraetName(userAgent, maxTouchPoints, platform), tag());
				const neu = await mitKennung('anlegen', { antwort: passkey.toJSON(), name });
				return angelegt(f, neu);
			} catch (e) {
				// Weggewischt: Es ging nichts an den Server, dieselben Optionen gelten noch
				if (!gesendet && abgebrochen(e)) return { art: 'abgebrochen' };
				if (!gesendet && schonDa(e)) return { art: 'schonda', text: einrichtenFehler(e) };
				const status = statusVon(e);
				// Sicher abgelehnt: Auf dem Gerät bliebe sonst einer, den der Server nicht kennt
				if (gesendet && typeof status === 'number' && status >= 400 && status < 500)
					await geraetVergisst(kennung);
				else if (gesendet && frisch === f) {
					// Nur die Antwort ging verloren? Sonst hieße es „Fehler“, und der Passkey ist da
					unklar = kennung;
					const da = await nachsehen().catch(() => null);
					if (da) return da;
				}
				if (status === 401) return { art: 'anmelden' };
				await vorbereiten();
				return { art: 'fehler', text: einrichtenFehler(e) };
			} finally {
				if (abfrage === diese) abfrage = null;
			}
		},

		async entfernen(eintrag) {
			await mitKennung('entfernen', { id: eintrag.id });
			// Die alten Optionen schließen ihn noch aus: Kennt der Browser signalUnknownCredential nicht, hieße es beim
			// Hinzufügen „hat schon einen“
			optionen = null;
			runde++;
			void vorbereiten();
			await geraetVergisst(eintrag.credential_id);
		}
	};
}
