import type { PasskeyBrowser } from './passkey';

/** Was der Baustein vom Browser braucht (`globalThis`; im Test nachgespielt) */
export interface EinrichtenBrowser extends Omit<PasskeyBrowser, 'navigator'> {
	navigator?: {
		credentials?: {
			get(o: CredentialRequestOptions): Promise<unknown>;
			create(o: CredentialCreationOptions): Promise<unknown>;
		};
		userAgent?: string;
		maxTouchPoints?: number;
		platform?: string;
	};
}

export interface PasskeyEintrag {
	id: string;
	name: string;
	credential_id: string;
	/** ISO-Zeit, leer: noch nie */
	zuletzt_benutzt: string;
}

export type HinzufuegenErgebnis =
	| { art: 'hinzugefuegt'; neu: { id: string; name: string; credential_id: string } }
	/** Weggewischt oder inzwischen `vergessen`: ohne Meldung */
	| { art: 'abgebrochen' }
	/** Schon ein Versuch unterwegs */
	| { art: 'laeuft' }
	/** Die Anmeldung ist zu lange her oder hat schon einen angelegt: neu mit Passwort und Code */
	| { art: 'anmelden' }
	/** Über den Schlüsselbund ist schon einer da: Hier ist nichts mehr zu tun */
	| { art: 'schonda'; text: string }
	| { art: 'fehler'; text: string };

export interface PasskeyEinrichten {
	/**
	 * Nach Passwort und Code: die Kennung des Servers, nur im Speicher. `konto` ist das Konto, das die App jetzt
	 * zeigt. `false`: keine brauchbare Kennung (Server ohne diese Wege, Anmeldung mit Passkey)
	 */
	merken(kennung: unknown, konto: string): boolean;
	/** Blatt zu, „Nicht jetzt“, abgemeldet, anderes Konto: Kennung weg, eine offene Abfrage endet */
	vergessen(): void;
	/** Konto der gemerkten Kennung, '' ohne gültige */
	konto(): string;
	/** Frisch angemeldet und mit dieser Anmeldung noch keinen angelegt */
	kannHinzufuegen(): boolean;
	/** Können es Gerät und Server? Sonst weder Angebot noch Zeile zeigen */
	moeglich(): Promise<boolean>;
	/** Optionen vorab holen, damit `hinzufuegen` direkt beim Tippen fragt */
	vorbereiten(): Promise<boolean>;
	/** Solange das Blatt offen ist: Optionen frisch halten; → beim Schließen aufrufen */
	wachhalten(): () => void;
	/** Direkt im Tippen aufrufen (kein await davor) */
	hinzufuegen(): Promise<HinzufuegenErgebnis>;
	liste(): Promise<PasskeyEintrag[]>;
	entfernen(eintrag: Pick<PasskeyEintrag, 'id' | 'credential_id'>): Promise<void>;
	/** credential_id des Passkeys, der auf diesem Gerät angelegt wurde ('' = keiner) – nur eine Anzeige */
	hier(): string;
	/** Dieses Konto wurde auf diesem Gerät schon gefragt */
	gefragt(konto: string): boolean;
	/** Vor dem Zeigen: nie wieder fragen. `false`, wenn das Gerät es sich nicht merkt – dann nicht fragen */
	angebotMerken(konto: string): boolean;
	/** „Nächstes Mal mit Passkey anmelden?“ jetzt zeigen? Optionen liegen dann bereit */
	angebotPruefen(): Promise<boolean>;
}

export declare const EINRICHTEN_MS: number;
export declare const ANGEBOT_MS: number;
/** Kann dieses Gerät einen Passkey anlegen? Sonst zeigt die App nichts davon */
export declare function anlegenMoeglich(w?: EinrichtenBrowser): Promise<boolean>;
/** Gerät für den Namen: iPhone, iPad, sonst „Gerät“ */
export declare function geraetName(ua: string, beruehrpunkte?: number, plattform?: string): string;
/** Vorschlag für den Namen: Gerät und Tag, z. B. „iPhone · 21.12.“ (tag: JJJJ-MM-TT) */
export declare function passkeyName(geraet: string, tag: string): string;
/** „zuletzt heute“, „zuletzt gestern“, „zuletzt 19.10.“ oder „noch nicht benutzt“ (Zeit wie von PocketBase) */
export declare function benutztText(zuletzt: string, jetzt?: number): string;
/** Fehler in Worten */
export declare function einrichtenFehler(e: unknown): string;
/** Dem Schlüsselbund sagen, dass es den Passkey beim Server nicht gibt (Safari 26+); wirft nie */
export declare function passkeyVergessen(
	w: EinrichtenBrowser,
	rpId: string,
	credentialId: string
): Promise<void>;
export declare function passkeyEinrichten(o: {
	/** An den Server der Konten; wirft Fehler mit `status` (0 = keine Verbindung) und `message` */
	senden: (
		weg: 'verfuegbar' | 'liste' | 'optionen' | 'anlegen' | 'entfernen',
		koerper: object
	) => Promise<any>;
	/** Vorsatz für die zwei Merker in localStorage, je App ein eigener */
	praefix: string;
	/** Heute, JJJJ-MM-TT (für den Namen) */
	tag: () => string;
	w?: EinrichtenBrowser;
	speicher?: Pick<Storage, 'getItem' | 'setItem'> | null;
}): PasskeyEinrichten;
