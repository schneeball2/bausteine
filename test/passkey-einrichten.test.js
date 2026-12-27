// node --test: Passkeys einrichten gegen einen nachgespielten Browser und Server
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import {
	ANGEBOT_MS,
	EINRICHTEN_MS,
	anlegenMoeglich,
	benutztText,
	einrichtenFehler,
	geraetName,
	passkeyEinrichten,
	passkeyName
} from '../src/passkey-einrichten.js';
import { OPTIONEN_MS } from '../src/passkey.js';

const ruhe = () => new Promise((ok) => setImmediate(ok));
const fehler = (status, message = '') => Object.assign(new Error(message), { status });
const benannt = (name) => Object.assign(new Error(), { name });
const KENNUNG = 'k'.repeat(43);

function aufbau({ create, server = {}, kann = async () => true, speicher } = {}) {
	const ablauf = [];
	const koerper = [];
	const vergessen = [];
	const hoerer = {};
	const merker = new Map();
	let nummer = 0;
	const w = {
		PublicKeyCredential: Object.assign(function () {}, {
			parseRequestOptionsFromJSON: (o) => o,
			parseCreationOptionsFromJSON: (o) => o,
			isUserVerifyingPlatformAuthenticatorAvailable: kann,
			signalUnknownCredential: async (x) => void vergessen.push(x)
		}),
		navigator: {
			userAgent: 'iPhone',
			credentials: {
				get: () => assert.fail('nicht anmelden'),
				create: (o) => {
					ablauf.push(`create ${o.publicKey.challenge}`);
					return create ? create(o) : Promise.resolve({ id: 'neu', toJSON: () => ({ id: 'neu' }) });
				}
			}
		},
		document: {
			visibilityState: 'visible',
			addEventListener: (art, f) => (hoerer[art] = f),
			removeEventListener: (art) => delete hoerer[art]
		}
	};
	const antworten = {
		verfuegbar: () => ({ verfuegbar: true, rpId: 'beispiel.test' }),
		liste: () => ({ passkeys: [] }),
		optionen: () => ({ challenge: `c${++nummer}` }),
		anlegen: (k) => ({ id: '1', name: k.name, credential_id: 'neu' }),
		entfernen: () => ({ ok: true }),
		...server
	};
	const e = passkeyEinrichten({
		w,
		praefix: 'probe',
		tag: () => '2026-12-27',
		speicher:
			speicher === undefined
				? { getItem: (k) => merker.get(k) ?? null, setItem: (k, v) => void merker.set(k, v) }
				: speicher,
		senden: async (weg, k) => {
			ablauf.push(weg);
			koerper.push(k);
			return antworten[weg](k);
		}
	});
	return { e, w, ablauf, koerper, vergessen, hoerer, merker, antworten };
}

describe('Passkeys einrichten', () => {
	beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] }));
	afterEach(() => mock.timers.reset());

	it('nur wenn Gerät und Server es können; alter Server: nichts', async () => {
		assert.equal(await aufbau().e.moeglich(), true);
		assert.equal(await aufbau({ kann: async () => false }).e.moeglich(), false);
		for (const verfuegbar of [
			() => Promise.reject(fehler(404)),
			() => '<!doctype html>',
			() => ({ verfuegbar: false, rpId: '' }),
			() => ({ verfuegbar: 'true' }),
			() => null
		])
			assert.equal(await aufbau({ server: { verfuegbar } }).e.moeglich(), false);
		assert.equal(await anlegenMoeglich({}), false);
	});

	it('Angebot: einmal je Konto, Optionen liegen bereit, create() ohne await beim Tippen', async () => {
		const a = aufbau();
		assert.equal(a.e.merken(KENNUNG, 'k1'), true);
		assert.equal(await a.e.angebotPruefen(), true);
		assert.equal(a.e.angebotMerken('k1'), true);
		const vorher = a.ablauf.length;
		const laeuft = a.e.hinzufuegen();
		assert.deepEqual(a.ablauf.slice(vorher), ['create c1']);
		assert.deepEqual(await a.e.hinzufuegen(), { art: 'laeuft' });
		assert.deepEqual(await laeuft, {
			art: 'hinzugefuegt',
			neu: { id: '1', name: 'iPhone · 27.12.', credential_id: 'neu' }
		});
		assert.deepEqual(a.koerper.at(-1), {
			kennung: KENNUNG,
			antwort: { id: 'neu' },
			name: 'iPhone · 27.12.'
		});
		assert.equal(a.e.hier(), 'neu');
		// Einer je Anmeldung
		assert.equal(a.e.kannHinzufuegen(), false);
		assert.deepEqual(await a.e.hinzufuegen(), { art: 'anmelden' });
		// Liste und Entfernen gehen weiter
		assert.deepEqual(await a.e.liste(), []);
		// Neu angemeldet: nicht noch einmal fragen
		a.e.merken(KENNUNG, 'k1');
		assert.equal(await a.e.angebotPruefen(), false);
	});

	it('kein Angebot: ohne Kennung, schon einer von hier, Gerät merkt sich nichts, zu spät', async () => {
		const ohne = aufbau();
		for (const k of [undefined, '', 'kurz', 5, KENNUNG + 'x', `${'k'.repeat(42)} `])
			assert.equal(ohne.e.merken(k, 'k1'), false);
		assert.equal(ohne.e.merken(KENNUNG, ''), false);
		assert.equal(await ohne.e.angebotPruefen(), false);
		assert.deepEqual(ohne.ablauf, []);

		const da = aufbau({ server: { liste: () => ({ passkeys: [{ credential_id: 'von-hier' }] }) } });
		da.merker.set('probe-passkey-hier', 'von-hier');
		da.e.merken(KENNUNG, 'k1');
		assert.equal(await da.e.angebotPruefen(), false);

		const wirft = () => {
			throw new Error('gesperrt');
		};
		for (const speicher of [null, { getItem: wirft, setItem: wirft }])
			assert.equal(aufbau({ speicher }).e.angebotMerken('k1'), false);

		const spaet = aufbau({
			server: { liste: () => (mock.timers.tick(ANGEBOT_MS), { passkeys: [] }) }
		});
		spaet.e.merken(KENNUNG, 'k1');
		assert.equal(await spaet.e.angebotPruefen(), false);
	});

	it('die Kennung liegt nie auf dem Gerät und nach 14 Minuten gilt sie nicht mehr', async () => {
		const a = aufbau();
		a.e.merken(KENNUNG, 'k1');
		await a.e.angebotPruefen();
		a.e.angebotMerken('k1');
		await a.e.hinzufuegen();
		assert.deepEqual(Object.fromEntries(a.merker), {
			'probe-passkey-angebot-k1': '1',
			'probe-passkey-hier': 'neu'
		});
		assert.ok(!JSON.stringify(a.e).includes(KENNUNG));
		assert.equal(a.e.konto(), 'k1');
		mock.timers.tick(EINRICHTEN_MS);
		assert.equal(a.e.konto(), '');
		const n = a.ablauf.length;
		await assert.rejects(a.e.liste(), { status: 401 });
		assert.equal(await a.e.vorbereiten(), false);
		assert.deepEqual(await a.e.hinzufuegen(), { art: 'anmelden' });
		assert.equal(a.ablauf.length, n);
	});

	it('vergessen während Face ID: Die Abfrage endet, nichts geht hinaus, der Schlüsselbund erfährt es', async () => {
		const a = aufbau({
			create: ({ signal }) =>
				new Promise((_, nein) => signal.addEventListener('abort', () => nein(signal.reason)))
		});
		await a.e.moeglich();
		a.e.merken(KENNUNG, 'k1');
		await a.e.vorbereiten();
		const laeuft = a.e.hinzufuegen();
		a.e.vergessen();
		assert.deepEqual(await laeuft, { art: 'abgebrochen' });
		assert.ok(!a.ablauf.includes('anlegen'));

		// Das Gerät war schneller als der Abbruch
		let fertig;
		const b = aufbau({ create: () => new Promise((ok) => (fertig = ok)) });
		await b.e.moeglich();
		b.e.merken(KENNUNG, 'k1');
		await b.e.vorbereiten();
		const auch = b.e.hinzufuegen();
		b.e.merken('m'.repeat(43), 'k2');
		fertig({ id: 'waise', toJSON: () => ({}) });
		assert.deepEqual(await auch, { art: 'abgebrochen' });
		assert.ok(!b.ablauf.includes('anlegen'));
		assert.deepEqual(b.vergessen, [{ rpId: 'beispiel.test', credentialId: 'waise' }]);
		assert.equal(b.e.konto(), 'k2');
	});

	it('Optionen für ein vergessenes Konto zählen nicht', async () => {
		let antworten;
		const a = aufbau({ server: { optionen: () => new Promise((ok) => (antworten = ok)) } });
		a.e.merken(KENNUNG, 'k1');
		const holt = a.e.vorbereiten();
		await ruhe();
		a.e.merken('m'.repeat(43), 'k2');
		antworten({ challenge: 'alt' });
		assert.equal(await holt, false);
		void a.e.hinzufuegen();
		assert.ok(!a.ablauf.some((x) => x.startsWith('create')));
	});

	it('weggewischt: dieselben Optionen; schon einer da; abgelehnt: neue Optionen und kein Rest auf dem Gerät', async () => {
		let wie = () => Promise.reject(benannt('NotAllowedError'));
		const a = aufbau({ create: () => wie() });
		await a.e.moeglich();
		a.e.merken(KENNUNG, 'k1');
		await a.e.vorbereiten();
		assert.deepEqual(await a.e.hinzufuegen(), { art: 'abgebrochen' });
		wie = () => Promise.reject(benannt('InvalidStateError'));
		assert.deepEqual(await a.e.hinzufuegen(), {
			art: 'schonda',
			text: 'Dieses Gerät hat schon einen Passkey für dieses Konto.'
		});
		assert.deepEqual(a.vergessen, []);
		wie = () => Promise.resolve({ id: 'neu', toJSON: () => ({}) });
		a.antworten.anlegen = () => Promise.reject(fehler(400, 'Schon genug Passkeys.'));
		assert.deepEqual(await a.e.hinzufuegen(), { art: 'fehler', text: 'Schon genug Passkeys.' });
		assert.equal(a.vergessen.length, 1);
		assert.deepEqual(
			a.ablauf.filter((x) => x.startsWith('create')),
			['create c1', 'create c1', 'create c1']
		);
		// Keine Antwort: Vielleicht ist er doch gespeichert, dann bleibt er
		a.antworten.anlegen = () => Promise.reject(fehler(0));
		assert.match((await a.e.hinzufuegen()).text, /Keine Verbindung/);
		// create, anlegen, nachsehen, neue Optionen
		assert.deepEqual(a.ablauf.slice(-4), ['create c2', 'anlegen', 'liste', 'optionen']);
		assert.equal(a.vergessen.length, 1);
	});

	it('der Server kennt die Kennung nicht mehr (neues Passwort): neu anmelden', async () => {
		const a = aufbau();
		a.e.merken(KENNUNG, 'k1');
		await a.e.vorbereiten();
		a.antworten.anlegen = a.antworten.liste = () => Promise.reject(fehler(401, 'Bitte neu.'));
		assert.deepEqual(await a.e.hinzufuegen(), { art: 'anmelden' });
		assert.equal(a.e.konto(), '');
		a.e.merken(KENNUNG, 'k1');
		await assert.rejects(a.e.liste(), { status: 401 });
		assert.equal(a.e.kannHinzufuegen(), false);
	});

	it('Optionen: nach 4 Minuten neue, der Grund für keine wird gesagt', async () => {
		const a = aufbau();
		a.e.merken(KENNUNG, 'k1');
		await a.e.vorbereiten();
		const ende = a.e.wachhalten();
		mock.timers.tick(OPTIONEN_MS);
		await ruhe();
		assert.deepEqual(a.ablauf, ['optionen', 'optionen']);
		a.hoerer.visibilitychange();
		await ruhe();
		assert.equal(a.ablauf.length, 2);
		ende();
		assert.deepEqual(a.hoerer, {});
		mock.timers.tick(OPTIONEN_MS);
		assert.equal((await a.e.hinzufuegen()).text, 'Bitte gleich noch einmal tippen.');
		mock.timers.tick(OPTIONEN_MS);
		a.antworten.optionen = () => Promise.reject(fehler(400, 'Schon genug Passkeys.'));
		assert.deepEqual(await a.e.hinzufuegen(), { art: 'fehler', text: 'Schon genug Passkeys.' });
	});

	it('entfernen: erst der Server, dann der Schlüsselbund', async () => {
		const a = aufbau();
		await a.e.moeglich();
		a.e.merken(KENNUNG, 'k1');
		await a.e.entfernen({ id: '7', credential_id: 'x' });
		assert.deepEqual(a.koerper[a.ablauf.indexOf('entfernen')], { kennung: KENNUNG, id: '7' });
		assert.deepEqual(a.vergessen, [{ rpId: 'beispiel.test', credentialId: 'x' }]);
		a.antworten.entfernen = () => Promise.reject(fehler(404, 'Weg.'));
		await assert.rejects(a.e.entfernen({ id: '8', credential_id: 'y' }), { status: 404 });
		assert.equal(a.vergessen.length, 1);
	});

	it('entfernen, dann wieder hinzufügen: neue Optionen, auch wenn alte noch unterwegs sind', async () => {
		// Browser ohne signalUnknownCredential: Der Schlüsselbund behält ihn, nur neue Optionen helfen
		let da = [{ id: '1', name: 'x', credential_id: 'alt' }];
		const a = aufbau({
			create: (o) =>
				o.publicKey.ohne.includes('alt')
					? Promise.reject(benannt('InvalidStateError'))
					: Promise.resolve({ id: 'neu', toJSON: () => ({ id: 'neu' }) }),
			server: {
				optionen: () => ({ challenge: 'c', ohne: da.map((p) => p.credential_id) }),
				entfernen: () => ((da = []), { ok: true })
			}
		});
		delete a.w.PublicKeyCredential.signalUnknownCredential;
		a.e.merken(KENNUNG, 'k1');
		await a.e.vorbereiten();
		assert.equal((await a.e.hinzufuegen()).art, 'schonda');
		await a.e.entfernen({ id: '1', credential_id: 'alt' });
		await ruhe();
		assert.equal((await a.e.hinzufuegen()).art, 'hinzugefuegt');

		// Die Antwort mit den alten Optionen kommt erst nach dem Entfernen
		const antworten = [];
		const b = aufbau({ server: { optionen: () => new Promise((ok) => antworten.push(ok)) } });
		b.e.merken(KENNUNG, 'k1');
		void b.e.vorbereiten();
		await ruhe();
		await b.e.entfernen({ id: '1', credential_id: 'alt' });
		await ruhe();
		antworten[1]({ challenge: 'neu' });
		await ruhe();
		antworten[0]({ challenge: 'alt' });
		await ruhe();
		await b.e.hinzufuegen();
		assert.equal(b.ablauf.at(-2), 'create neu');
	});

	it('entfernen ohne vorheriges `moeglich`: Der Schlüsselbund erfährt es trotzdem', async () => {
		const a = aufbau();
		a.e.merken(KENNUNG, 'k1');
		await a.e.entfernen({ id: '1', credential_id: 'alt' });
		assert.deepEqual(a.vergessen, [{ rpId: 'beispiel.test', credentialId: 'alt' }]);
	});

	it('Antwort auf „anlegen“ verloren: nachsehen und ehrlich sagen, ob er da ist', async () => {
		const eintrag = { id: '7', name: 'iPhone · 27.12.', credential_id: 'neu', zuletzt_benutzt: '' };
		const neu = { id: '7', name: 'iPhone · 27.12.', credential_id: 'neu' };
		const verloren = () => Promise.reject(fehler(0));
		const los = async (server) => {
			const a = aufbau({ server: { anlegen: verloren, ...server } });
			a.e.merken(KENNUNG, 'k1');
			await a.e.vorbereiten();
			return a;
		};
		// Das Netz ist gleich wieder da
		const a = await los({ liste: () => ({ passkeys: [eintrag] }) });
		assert.deepEqual(await a.e.hinzufuegen(), { art: 'hinzugefuegt', neu });
		assert.equal(a.e.hier(), 'neu');
		assert.equal(a.e.kannHinzufuegen(), false);

		// Erst beim zweiten Tippen; ein weiterer entsteht nicht
		const b = await los({ liste: verloren });
		assert.match((await b.e.hinzufuegen()).text, /Keine Verbindung/);
		assert.match((await b.e.hinzufuegen()).text, /Keine Verbindung/);
		b.antworten.liste = () => ({ passkeys: [eintrag] });
		assert.deepEqual(await b.e.hinzufuegen(), { art: 'hinzugefuegt', neu });
		assert.equal(b.ablauf.filter((x) => x.startsWith('create')).length, 1);
		assert.deepEqual(b.vergessen, []);

		// Nie angekommen: Der Rest auf dem Gerät geht weg, ein neuer Versuch geht
		const c = await los({ liste: verloren });
		await c.e.hinzufuegen();
		c.antworten.liste = () => ({ passkeys: [] });
		c.antworten.anlegen = (k) => ({ id: '8', name: k.name, credential_id: 'neu' });
		assert.equal((await c.e.hinzufuegen()).art, 'hinzugefuegt');
		assert.deepEqual(c.vergessen, [{ rpId: 'beispiel.test', credentialId: 'neu' }]);
	});

	it('zuletzt benutzt', () => {
		const jetzt = new Date(2026, 11, 27, 0, 30).getTime();
		const am = (...d) => benutztText(new Date(...d).toISOString().replace('T', ' '), jetzt);
		assert.equal(benutztText('', jetzt), 'noch nicht benutzt');
		assert.equal(benutztText('quatsch', jetzt), 'noch nicht benutzt');
		assert.equal(am(2026, 11, 27, 0, 10), 'zuletzt heute');
		assert.equal(am(2026, 11, 26, 23, 50), 'zuletzt gestern');
		assert.equal(am(2026, 9, 5, 12), 'zuletzt 5.10.');
		assert.equal(am(2025, 11, 31, 12), 'zuletzt 31.12.2025');
	});

	it('Namen und Fehler', () => {
		assert.equal(geraetName('Mozilla/5.0 (iPhone; …)'), 'iPhone');
		assert.equal(geraetName('Mozilla/5.0 (Macintosh; …)', 5), 'iPad');
		assert.equal(geraetName('Mozilla/5.0 (Macintosh; …)', 0), 'Gerät');
		assert.equal(passkeyName('iPad', '2026-12-27'), 'iPad · 27.12.');
		assert.equal(passkeyName('iPad', 'heute'), 'iPad');
		assert.equal(
			einrichtenFehler(fehler(401, 'The request requires valid record authorization token.')),
			'Die Anmeldung gilt nicht mehr. Bitte neu anmelden.'
		);
		assert.match(einrichtenFehler(fehler(500, 'intern')), /nicht geklappt/);
	});
});
