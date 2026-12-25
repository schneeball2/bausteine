// node --test: der Baustein gegen einen nachgespielten Browser und Server
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import { OPTIONEN_MS, passkeyAnmeldung, passkeyFehler, passkeyMoeglich } from '../src/passkey.js';

/** Alles Wartende (Versprechen) laufen lassen – `setImmediate` ist nicht gestellt */
const ruhe = () => new Promise((ok) => setImmediate(ok));
const fehler = (status, message = '') => Object.assign(new Error(message), { status });

function aufbau({ kann = async () => true, get, senden } = {}) {
	const ablauf = [];
	const hoerer = {};
	const w = {
		PublicKeyCredential: Object.assign(function () {}, {
			parseRequestOptionsFromJSON: (o) => o,
			isUserVerifyingPlatformAuthenticatorAvailable: kann
		}),
		navigator: {
			credentials: {
				get: (o) => {
					ablauf.push(`get ${o.publicKey.challenge}`);
					return get ? get(o) : Promise.resolve({ toJSON: () => ({ id: 'x' }) });
				}
			}
		},
		document: {
			addEventListener: (art, f) => (hoerer[art] = f),
			removeEventListener: (art) => delete hoerer[art]
		}
	};
	let nummer = 0;
	const staende = [];
	const p = passkeyAnmeldung({
		w,
		stand: (s) => staende.push(s),
		senden: async (weg, koerper) => {
			ablauf.push(weg);
			const eigene = await senden?.(weg, koerper);
			return eigene ?? (weg === 'anmelden' ? { token: 't' } : { challenge: `c${++nummer}` });
		}
	});
	return { p, w, ablauf, hoerer, staende, s: () => staende.at(-1) };
}

describe('passkey', () => {
	beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] }));
	afterEach(() => mock.timers.reset());

	it('fragt die Fähigkeit, nicht den Namen des Geräts', async () => {
		assert.equal(await passkeyMoeglich(aufbau().w), true);
		assert.equal(await passkeyMoeglich(aufbau({ kann: async () => false }).w), false);
		assert.equal(
			await passkeyMoeglich(aufbau({ kann: () => Promise.reject(new Error()) }).w),
			false
		);
		assert.equal(await passkeyMoeglich({}), false);
		const alt = aufbau().w;
		delete alt.PublicKeyCredential.parseRequestOptionsFromJSON;
		assert.equal(await passkeyMoeglich(alt), false);
	});

	it('Knopf steht mit dem Formular da, gesperrt bis zur Antwort; get() ohne await beim Tippen', async () => {
		const a = aufbau();
		const ende = a.p.starten();
		await ruhe();
		// Nie ein Stand mit Formular, aber noch ohne Knopf
		assert.deepEqual(a.staende[0], { gefragt: true, zeigen: true, bereit: false, laeuft: false });
		assert.equal(a.s().bereit, true);
		const uebernommen = [];
		const laeuft = a.p.tippen((antwort) => void uebernommen.push(antwort));
		assert.deepEqual(a.ablauf, ['optionen-anmelden', 'get c1']);
		assert.deepEqual(await a.p.tippen(() => {}), { art: 'laeuft' });
		assert.deepEqual(await laeuft, { art: 'angemeldet' });
		assert.deepEqual(uebernommen, [{ token: 't' }]);
		assert.equal(a.s().laeuft, false);
		ende();
		assert.deepEqual(a.hoerer, {});
	});

	it('abgebrochen: ohne Meldung, die nächste Challenge liegt schon bereit', async () => {
		const a = aufbau({
			get: () => Promise.reject(Object.assign(new Error(), { name: 'NotAllowedError' }))
		});
		a.p.starten();
		await ruhe();
		assert.deepEqual(await a.p.tippen(() => assert.fail('nicht angemeldet')), {
			art: 'abgebrochen'
		});
		void a.p.tippen(() => {});
		assert.deepEqual(a.ablauf, ['optionen-anmelden', 'get c1', 'optionen-anmelden', 'get c2']);
	});

	it('Formular verschwindet während der Abfrage: sie endet, nichts wird angemeldet oder geholt', async () => {
		const a = aufbau({
			get: ({ signal }) =>
				new Promise((_, nein) => signal.addEventListener('abort', () => nein(signal.reason)))
		});
		const ende = a.p.starten();
		await ruhe();
		const laeuft = a.p.tippen(() => assert.fail('nicht angemeldet'));
		ende();
		assert.deepEqual(await laeuft, { art: 'abgebrochen' });
		assert.deepEqual(a.ablauf, ['optionen-anmelden', 'get c1']);
	});

	it('lehnt die App ab, kommt ihr Satz; hängt das Netz danach, trotzdem nach 2 Sekunden', async () => {
		let haengt = false;
		const a = aufbau({ senden: () => (haengt ? new Promise(() => {}) : undefined) });
		a.p.starten();
		await ruhe();
		let ergebnis;
		void a.p
			.tippen(() => {
				haengt = true;
				throw fehler(400, 'Anderes Konto.');
			})
			.then((e) => (ergebnis = e));
		await ruhe();
		assert.equal(ergebnis, undefined);
		mock.timers.tick(2000);
		await ruhe();
		assert.deepEqual(ergebnis, { art: 'fehler', text: 'Anderes Konto.' });
	});

	it('Optionen veraltet: nicht get(), sondern neue holen', async () => {
		const b = aufbau();
		const ende = b.p.starten();
		await ruhe();
		ende();
		mock.timers.tick(OPTIONEN_MS);
		assert.deepEqual(await b.p.tippen(() => {}), {
			art: 'fehler',
			text: 'Bitte gleich noch einmal tippen.'
		});
		assert.deepEqual(b.ablauf, ['optionen-anmelden', 'optionen-anmelden']);
	});

	it('Gerät kann es nicht oder antwortet zu spät: Formular ohne Knopf, er kommt nie nach', async () => {
		const nein = aufbau({ kann: async () => false });
		nein.p.starten();
		await ruhe();
		assert.deepEqual(nein.s(), { gefragt: true, zeigen: false, bereit: false, laeuft: false });

		let antworten;
		const spaet = aufbau({ kann: () => new Promise((ok) => (antworten = ok)) });
		spaet.p.starten();
		await ruhe();
		assert.equal(spaet.staende.length, 0);
		mock.timers.tick(200);
		await ruhe();
		assert.equal(spaet.s().gefragt, true);
		antworten(true);
		await ruhe();
		assert.equal(spaet.s().zeigen, false);
		assert.deepEqual(spaet.ablauf, []);
	});

	it('Server kann es nicht (oder kennt den Weg nicht): Knopf weg, aber nicht unter dem Finger', async () => {
		for (const antwort of [
			() => Promise.reject(fehler(503)),
			() => ({}),
			() => Promise.reject(fehler(0))
		]) {
			let los;
			const tor = new Promise((ok) => (los = ok));
			const a = aufbau({ senden: async () => (await tor, antwort()) });
			a.p.starten();
			await ruhe();
			assert.equal(a.s().zeigen, true);
			a.hoerer.pointerdown();
			los();
			await ruhe();
			assert.equal(a.s().zeigen, true);
			a.hoerer.pointerup();
			mock.timers.tick(299);
			assert.equal(a.s().zeigen, true);
			mock.timers.tick(1);
			assert.equal(a.s().zeigen, false);
		}
	});

	it('alle 4 Minuten neue Optionen; fehlt dabei kurz das Netz, bleibt der Knopf', async () => {
		let netz = true;
		const a = aufbau({ senden: () => (netz ? undefined : Promise.reject(fehler(0))) });
		a.p.starten();
		await ruhe();
		netz = false;
		mock.timers.tick(OPTIONEN_MS);
		await ruhe();
		assert.equal(a.s().zeigen, true);
		netz = true;
		assert.equal((await a.p.tippen(() => {})).art, 'fehler');
		await ruhe();
		assert.equal((await a.p.tippen(() => {})).art, 'angemeldet');
	});

	it('Fehler in Worten, ohne Gerät oder Verfahren zu nennen', () => {
		assert.match(passkeyFehler(fehler(0)), /Keine Verbindung/);
		assert.match(passkeyFehler(fehler(429)), /Zu viele Versuche/);
		assert.equal(passkeyFehler(fehler(400, 'Passkey nicht erkannt.')), 'Passkey nicht erkannt.');
		for (const e of [fehler(500, 'intern'), new Error('intern'), null])
			assert.equal(passkeyFehler(e), 'Das hat nicht geklappt. Bitte noch einmal versuchen.');
	});
});
