// node --test: der Baustein gegen einen nachgespielten Browser und Server
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import { OPTIONEN_MS, passkeyAnmeldung, passkeyFehler, passkeyMoeglich } from '../src/passkey.js';

/** Alles Wartende (Versprechen) laufen lassen – `setImmediate` ist nicht gestellt */
const ruhe = () => new Promise((ok) => setImmediate(ok));
const fehler = (status, message = '') => Object.assign(new Error(message), { status });

function aufbau({ kann = async () => true, get, senden, vorschlag, imFeld } = {}) {
	const ablauf = [];
	const hoerer = {};
	const w = {
		PublicKeyCredential: Object.assign(function () {}, {
			parseRequestOptionsFromJSON: (o) => o,
			isUserVerifyingPlatformAuthenticatorAvailable: kann,
			...(imFeld ? { isConditionalMediationAvailable: imFeld } : {})
		}),
		navigator: {
			credentials: {
				get: (o) => {
					ablauf.push(
						`${o.mediation === 'conditional' ? 'warten' : 'get'} ${o.publicKey.challenge}`
					);
					return get ? get(o) : Promise.resolve({ toJSON: () => ({ id: 'x' }) });
				}
			}
		},
		document: {
			visibilityState: 'visible',
			addEventListener: (art, f) => (hoerer[art] = f),
			removeEventListener: (art) => delete hoerer[art]
		}
	};
	let nummer = 0;
	const staende = [];
	const p = passkeyAnmeldung({
		w,
		vorschlag,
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

	it('Gerät kann es nicht: Formular ohne Knopf', async () => {
		const nein = aufbau({ kann: async () => false });
		nein.p.starten();
		await ruhe();
		assert.deepEqual(nein.s(), { gefragt: true, zeigen: false, bereit: false, laeuft: false });
		// Ohne die nötigen Funktionen wird kein Platz gehalten
		const alt = aufbau();
		delete alt.w.PublicKeyCredential.parseRequestOptionsFromJSON;
		alt.p.starten();
		await ruhe();
		mock.timers.tick(3000);
		await ruhe();
		assert.ok(alt.staende.every((s) => !s.zeigen));
	});

	/** Das Gerät antwortet erst auf `antworten` */
	async function langsam(weiteres = {}) {
		let antworten;
		const a = aufbau({ kann: () => new Promise((ok) => (antworten = ok)), ...weiteres });
		const ende = a.p.starten();
		await ruhe();
		assert.equal(a.staende.length, 0);
		mock.timers.tick(200);
		await ruhe();
		return { ...a, ende, antworten: async (ja) => (antworten(ja), await ruhe()) };
	}

	it('Gerät antwortet nach 0,2 s: Der gesperrte Knopf hält den Platz, das Ja zählt', async () => {
		const a = await langsam();
		assert.deepEqual(a.staende, [{ gefragt: true, zeigen: true, bereit: false, laeuft: false }]);
		// Den Server fragt erst das Ja, auch nicht beim Zurückkommen
		a.hoerer.visibilitychange?.();
		assert.deepEqual(a.ablauf, []);
		mock.timers.tick(2000);
		await a.antworten(true);
		assert.ok(a.staende.every((s) => s.zeigen));
		assert.equal(a.s().bereit, true);
		mock.timers.tick(5000);
		assert.equal(a.s().zeigen, true);
		assert.deepEqual(await a.p.tippen(() => {}), { art: 'angemeldet' });
	});

	it('spätes Nein und zu langes Warten: Der Knopf geht, aber nicht unter dem Finger', async () => {
		for (const ende of ['nein', 'frist']) {
			const a = await langsam();
			a.hoerer.pointerdown();
			if (ende === 'nein') await a.antworten(false);
			else mock.timers.tick(2800);
			assert.equal(a.s().zeigen, true);
			a.hoerer.pointerup();
			mock.timers.tick(299);
			assert.equal(a.s().zeigen, true);
			mock.timers.tick(1);
			assert.equal(a.s().zeigen, false);
			assert.deepEqual(a.ablauf, []);
		}
	});

	it('spätes Nein, zu langes Warten, Server kann es nicht: Der Knopf geht erst, wenn niemand schreibt', async () => {
		for (const ende of ['nein', 'frist', 'server']) {
			const a = await langsam(
				ende === 'server' ? { senden: () => Promise.reject(fehler(503)) } : {}
			);
			a.w.document.activeElement = { matches: () => true };
			if (ende === 'frist') mock.timers.tick(2800);
			else await a.antworten(ende === 'server');
			// Von einem Feld ins nächste
			a.hoerer.focusout();
			mock.timers.tick(5000);
			assert.deepEqual([a.s().zeigen, a.s().bereit], [true, false], ende);
			a.w.document.activeElement = null;
			a.hoerer.focusout();
			mock.timers.tick(300);
			assert.equal(a.s().zeigen, false, ende);
		}
	});

	it('Frist vorbei, während jemand schreibt, dann doch Ja: Der Knopf bleibt und wird frei', async () => {
		const a = await langsam();
		a.w.document.activeElement = { matches: () => true };
		mock.timers.tick(2800);
		assert.deepEqual([a.s().zeigen, a.s().bereit], [true, false]);
		await a.antworten(true);
		a.w.document.activeElement = null;
		a.hoerer.focusout();
		mock.timers.tick(300);
		assert.deepEqual([a.s().zeigen, a.s().bereit], [true, true]);
	});

	it('Server kann es nicht mehr, während jemand schreibt: gesperrt, auch nach neuen Optionen', async () => {
		let geht = true;
		const a = aufbau({ senden: () => (geht ? undefined : Promise.reject(fehler(503))) });
		a.p.starten();
		await ruhe();
		assert.equal(a.s().bereit, true);
		a.w.document.activeElement = { matches: () => true };
		for (geht of [false, true]) {
			mock.timers.tick(OPTIONEN_MS);
			await ruhe();
			assert.deepEqual([a.s().zeigen, a.s().bereit], [true, false]);
		}
		a.w.document.activeElement = null;
		a.hoerer.focusout();
		mock.timers.tick(300);
		assert.equal(a.s().zeigen, false);
	});

	it('Ja nach 3 Sekunden: Der Knopf kommt dazu, wenn niemand tippt oder schreibt', async () => {
		const frei = await langsam();
		mock.timers.tick(2800);
		assert.equal(frei.s().zeigen, false);
		await frei.antworten(true);
		assert.deepEqual([frei.s().zeigen, frei.s().bereit], [true, true]);

		const a = await langsam();
		mock.timers.tick(2800);
		const feld = { matches: () => true };
		a.w.document.activeElement = feld;
		a.hoerer.pointerdown();
		await a.antworten(true);
		a.hoerer.pointerup();
		mock.timers.tick(300);
		// Losgelassen, aber im Feld wird geschrieben
		assert.deepEqual([a.s().zeigen, a.s().bereit], [false, true]);
		// Von einem Feld ins nächste
		a.hoerer.focusout();
		mock.timers.tick(300);
		assert.equal(a.s().zeigen, false);
		a.w.document.activeElement = null;
		a.hoerer.focusout();
		mock.timers.tick(300);
		assert.equal(a.s().zeigen, true);
		a.ende();
		assert.deepEqual(a.hoerer, {});
	});

	it('Ja nach 3 Sekunden, aber der Server kann es nicht: Der Knopf kommt nicht mehr', async () => {
		const a = await langsam({ senden: () => Promise.reject(fehler(503)) });
		mock.timers.tick(2800);
		a.hoerer.pointerdown();
		await a.antworten(true);
		a.hoerer.pointerup();
		mock.timers.tick(300);
		assert.equal(a.s().zeigen, false);
	});

	it('Formular weg, bevor das Gerät antwortet: nichts mehr', async () => {
		const a = await langsam();
		a.ende();
		const vorher = a.staende.length;
		await a.antworten(true);
		mock.timers.tick(5000);
		assert.equal(a.staende.length, vorher);
		assert.deepEqual(a.ablauf, []);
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

/** Wie `aufbau`, dazu ein Feld, in dem jemand wählt oder wegwischt; zählt, was gleichzeitig läuft */
function mitFeld(weiteres = {}) {
	const offen = new Set();
	const ergebnisse = [];
	const uebernommen = [];
	let hoechstens = 0;
	const a = aufbau({
		imFeld: async () => true,
		vorschlag: {
			uebernehmen: (antwort) => {
				if (weiteres.lehntAb) throw fehler(400, 'Anderes Konto.');
				uebernommen.push(antwort);
			},
			ergebnis: (e) => ergebnisse.push(e)
		},
		get: ({ signal, mediation }) =>
			new Promise((ja, nein) => {
				const diese = {
					mediation,
					waehlen: () => (offen.delete(diese), ja({ toJSON: () => ({ id: 'x' }) })),
					wegwischen: () => (
						offen.delete(diese),
						nein(Object.assign(new Error(), { name: 'NotAllowedError' }))
					)
				};
				offen.add(diese);
				hoechstens = Math.max(hoechstens, offen.size);
				signal.addEventListener('abort', () => (offen.delete(diese), nein(signal.reason)));
			}),
		...weiteres
	});
	return {
		...a,
		ergebnisse,
		uebernommen,
		offen: () => [...offen],
		hoechstens: () => hoechstens
	};
}

describe('Vorschlag im Feld', () => {
	beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] }));
	afterEach(() => mock.timers.reset());
	const los = async (a) => {
		const ende = a.p.starten();
		await ruhe();
		await ruhe();
		return ende;
	};

	it('nur mit `vorschlag` und nur, wenn der Browser es kann', async () => {
		const ohne = aufbau({ imFeld: async () => true });
		await los(ohne);
		assert.deepEqual(ohne.ablauf, ['optionen-anmelden']);
		for (const imFeld of [undefined, async () => false, () => Promise.reject(new Error())]) {
			const a = mitFeld({ imFeld });
			await los(a);
			assert.deepEqual(a.ablauf, ['optionen-anmelden']);
			assert.equal(a.s().zeigen, true);
		}
	});

	it('Ja erst nach 3 Sekunden, während jemand schreibt: Der Vorschlag im Feld geht trotzdem', async () => {
		let antworten;
		const a = mitFeld({ kann: () => new Promise((ok) => (antworten = ok)) });
		a.p.starten();
		await ruhe();
		mock.timers.tick(200);
		await ruhe();
		mock.timers.tick(2800);
		a.w.document.activeElement = { matches: () => true };
		antworten(true);
		await ruhe();
		await ruhe();
		assert.deepEqual(a.ablauf, ['optionen-anmelden', 'warten c1']);
		assert.equal(a.s().zeigen, false);
		a.offen()[0].waehlen();
		await ruhe();
		assert.deepEqual(a.ergebnisse, [{ art: 'angemeldet' }]);
	});

	it('gewählt: dieselbe Übernahme, die Challenge gilt einmal, danach wartet nichts mehr', async () => {
		const a = mitFeld();
		await los(a);
		assert.deepEqual(a.ablauf, ['optionen-anmelden', 'warten c1']);
		assert.equal(a.s().laeuft, false);
		a.offen()[0].waehlen();
		await ruhe();
		assert.deepEqual(a.uebernommen, [{ token: 't' }]);
		assert.deepEqual(a.ergebnisse, [{ art: 'angemeldet' }]);
		assert.deepEqual(a.ablauf, ['optionen-anmelden', 'warten c1', 'anmelden']);
		assert.ok(a.staende.some((s) => s.laeuft));
	});

	it('Knopf: bricht die wartende im selben Tippen ab, nie laufen zwei; nach dem Wegwischen wartet sie neu', async () => {
		const a = mitFeld();
		await los(a);
		const ergebnis = a.p.tippen((x) => void a.uebernommen.push(x));
		assert.deepEqual(a.ablauf, ['optionen-anmelden', 'warten c1', 'get c1']);
		a.offen()[0].wegwischen();
		assert.deepEqual(await ergebnis, { art: 'abgebrochen' });
		assert.deepEqual(a.ablauf.slice(3), ['optionen-anmelden', 'warten c2']);
		assert.equal(a.hoechstens(), 1);
		assert.deepEqual(a.ergebnisse, []);
	});

	it('gewählt und im selben Augenblick getippt: Nur der Knopf zählt, gesendet wird einmal', async () => {
		const a = mitFeld();
		await los(a);
		a.offen()[0].waehlen();
		void a.p.tippen((x) => void a.uebernommen.push(x));
		await ruhe();
		assert.ok(!a.ablauf.includes('anmelden'));
		a.offen()[0].waehlen();
		await ruhe();
		assert.equal(a.ablauf.filter((x) => x === 'anmelden').length, 1);
		assert.equal(a.uebernommen.length, 1);
		assert.deepEqual(a.ergebnisse, []);
	});

	it('neue Optionen, während der Knopf fragt: Daneben wartet nichts', async () => {
		const a = mitFeld();
		await los(a);
		void a.p.tippen(() => {});
		mock.timers.tick(OPTIONEN_MS);
		await ruhe();
		assert.equal(a.ablauf.at(-1), 'optionen-anmelden');
		assert.deepEqual(
			a.offen().map((x) => x.mediation),
			[undefined]
		);
	});

	it('die App lehnt ab: ihr Satz, danach wartet die Abfrage mit neuer Challenge', async () => {
		const a = mitFeld({ lehntAb: true });
		await los(a);
		a.offen()[0].waehlen();
		await ruhe();
		await ruhe();
		assert.deepEqual(a.ergebnisse, [{ art: 'fehler', text: 'Anderes Konto.' }]);
		assert.deepEqual(a.uebernommen, []);
		assert.deepEqual(a.ablauf.slice(2), ['anmelden', 'optionen-anmelden', 'warten c2']);
	});

	it('Challenge erneuert, bevor sie abläuft; ohne Netz nach 30 Sekunden noch einmal', async () => {
		let netz = true;
		const a = mitFeld({ senden: () => (netz ? undefined : Promise.reject(fehler(0))) });
		await los(a);
		mock.timers.tick(OPTIONEN_MS);
		await ruhe();
		assert.deepEqual(a.ablauf.slice(2), ['optionen-anmelden', 'warten c2']);
		netz = false;
		mock.timers.tick(OPTIONEN_MS);
		await ruhe();
		// Die alte gilt noch eine Minute
		assert.equal(a.offen().length, 1);
		netz = true;
		mock.timers.tick(30_000);
		await ruhe();
		assert.equal(a.ablauf.at(-1), 'warten c3');
		assert.equal(a.hoechstens(), 1);
	});

	it('zurück aus dem Hintergrund: abgelaufen wird erneuert, und nie geht eine alte Challenge hinaus', async () => {
		let haengt = false;
		const a = mitFeld({ senden: () => (haengt ? new Promise(() => {}) : undefined) });
		await los(a);
		a.hoerer.visibilitychange();
		assert.equal(a.ablauf.length, 2);
		haengt = true;
		// Nur die Uhr geht weiter, die Zeitgeber standen
		mock.timers.setTime(5 * 60 * 1000);
		a.hoerer.visibilitychange();
		assert.equal(a.ablauf.at(-1), 'optionen-anmelden');
		a.offen()[0].waehlen();
		await ruhe();
		assert.equal(a.ergebnisse[0].art, 'fehler');
		assert.ok(!a.ablauf.includes('anmelden'));
	});

	it('Formular weg, während der Server prüft: nicht mehr übernommen, Knopf wie Feld', async () => {
		for (const weg of ['knopf', 'feld']) {
			let antworten;
			const a = mitFeld({
				senden: (w) => (w === 'anmelden' ? new Promise((ok) => (antworten = ok)) : undefined)
			});
			const ende = await los(a);
			const ergebnis = weg === 'knopf' && a.p.tippen((x) => void a.uebernommen.push(x));
			a.offen()[0].waehlen();
			await ruhe();
			assert.equal(a.ablauf.at(-1), 'anmelden');
			ende();
			antworten({ token: 'spät' });
			await ruhe();
			assert.deepEqual(a.uebernommen, []);
			assert.deepEqual(weg === 'knopf' ? await ergebnis : a.ergebnisse[0], { art: 'abgebrochen' });
			// Danach fragt niemand mehr
			assert.equal(a.ablauf.at(-1), 'anmelden');
		}
	});

	it('zurück aus dem Hintergrund, die Abfrage endete dort sofort: Der Vorschlag ist gleich wieder da', async () => {
		const a = mitFeld();
		await los(a);
		a.offen()[0].wegwischen();
		await ruhe();
		assert.equal(a.offen().length, 0);
		a.w.document.visibilityState = 'hidden';
		a.hoerer.visibilitychange();
		assert.equal(a.offen().length, 0);
		a.w.document.visibilityState = 'visible';
		a.hoerer.visibilitychange();
		assert.deepEqual(a.ablauf.slice(1), ['warten c1', 'warten c1']);
		a.hoerer.visibilitychange();
		assert.equal(a.offen().length, 1);
	});

	it('ruhen und Ende des Formulars brechen ab; ruhen(false) wartet mit derselben Challenge weiter', async () => {
		const a = mitFeld();
		const ende = await los(a);
		a.p.ruhen(true);
		assert.equal(a.offen().length, 0);
		mock.timers.tick(OPTIONEN_MS);
		await ruhe();
		assert.equal(a.offen().length, 0);
		a.p.ruhen(false);
		assert.equal(a.ablauf.at(-1), 'warten c2');
		ende();
		await ruhe();
		assert.equal(a.offen().length, 0);
		a.p.ruhen(false);
		assert.equal(a.offen().length, 0);
		assert.deepEqual(a.hoerer, {});
		assert.deepEqual(a.ergebnisse, []);
	});

	it('weggewischt: still, der Vorschlag kommt wieder; endet sie sofort, keine Schleife', async () => {
		const a = mitFeld();
		await los(a);
		mock.timers.tick(5000);
		a.offen()[0].wegwischen();
		await ruhe();
		assert.deepEqual(a.ablauf.slice(1), ['warten c1', 'warten c1']);
		a.offen()[0].wegwischen();
		await ruhe();
		assert.equal(a.ablauf.length, 3);
		assert.deepEqual(a.ergebnisse, []);
		// Der Knopf geht weiter
		void a.p.tippen(() => {});
		assert.equal(a.ablauf.at(-1), 'get c1');
	});

	it('Server kann es nicht mehr: nichts wartet', async () => {
		let kann = true;
		const a = mitFeld({ senden: () => (kann ? undefined : Promise.reject(fehler(503))) });
		await los(a);
		kann = false;
		mock.timers.tick(OPTIONEN_MS);
		await ruhe();
		assert.equal(a.offen().length, 0);
		assert.equal(a.s().zeigen, false);
	});
});
