/** Was der Baustein vom Browser braucht (`globalThis`; im Test nachgespielt) */
export interface PasskeyBrowser {
	PublicKeyCredential?: unknown;
	navigator?: { credentials?: { get(o: CredentialRequestOptions): Promise<unknown> } };
	document?: Pick<Document, 'addEventListener' | 'removeEventListener'> & {
		visibilityState?: DocumentVisibilityState;
		activeElement?: Element | null;
	};
}

export interface PasskeyStand {
	/** Das Gerät hat geantwortet (oder braucht länger, dann hält der gesperrte Knopf den Platz): Erst jetzt das Formular zeigen, sonst rückte es */
	gefragt: boolean;
	/** Knopf „Mit Passkey anmelden“ zeigen */
	zeigen: boolean;
	/** Gerät und Server haben geantwortet: Bis dahin steht der Knopf gesperrt da */
	bereit: boolean;
	/** Face ID, Fingerabdruck oder die Anmeldung danach läuft */
	laeuft: boolean;
}

export type PasskeyErgebnis =
	| { art: 'angemeldet' }
	/** Weggewischt oder kein Passkey da: ohne Meldung */
	| { art: 'abgebrochen' }
	/** Schon ein Versuch unterwegs */
	| { art: 'laeuft' }
	| { art: 'fehler'; text: string };

export interface PasskeyAnmeldung {
	/** Beim Einhängen des Formulars; → beim Aushängen aufrufen (beendet auch eine offene Abfrage) */
	starten(): () => void;
	/**
	 * Direkt im Tippen aufrufen (kein await davor). `uebernehmen` bekommt die Antwort des Servers und meldet
	 * die App an; wirft es, ist nichts angemeldet, und sein Fehler wird zur Meldung.
	 */
	tippen(uebernehmen: (antwort: any) => void | Promise<void>): Promise<PasskeyErgebnis>;
	/**
	 * Nicht mehr im Feld vorschlagen, solange etwas anderes läuft oder das Feld nicht zu sehen ist (Passwort
	 * wird geprüft, Code, „Passwort vergessen“); `false` schlägt wieder vor. Ohne `vorschlag` ohne Wirkung
	 */
	ruhen(an: boolean): void;
}

/** Den Passkey zusätzlich im Feld anbieten; das Feld braucht `autocomplete="username webauthn"` */
export interface PasskeyVorschlag {
	/** Wie bei `tippen` – dieselbe Prüfung, wem die Anmeldung gehört */
	uebernehmen: (antwort: any) => void | Promise<void>;
	/** Im Feld gewählt: wie es ausging. Weggewischt meldet sich nicht */
	ergebnis: (e: PasskeyErgebnis) => void;
}

export declare const OPTIONEN_MS: number;
export declare const GERAET_FRAGEN_MS: number;
export declare const PLATZ_HALTEN_MS: number;
export declare const NEUE_CHALLENGE_MS: number;
/** Kann dieses Gerät mit Passkey anmelden? Fragt die Fähigkeit, nie den Namen des Geräts */
export declare function passkeyMoeglich(w?: PasskeyBrowser): Promise<boolean>;
/** Weggewischt, kein Passkey gewählt oder das Formular ist weg? */
export declare function abgebrochen(e: unknown): boolean;
/** Fehler in Worten; bei 400, 403 und 503 der Satz des Servers (`status`, `message`) */
export declare function passkeyFehler(e: unknown): string;
export declare function passkeyAnmeldung(o: {
	/** POST an den Server der Konten; wirft Fehler mit `status` (0 = keine Verbindung) und `message` */
	senden: (weg: 'optionen-anmelden' | 'anmelden', koerper: object) => Promise<any>;
	/** Bei jeder Änderung – die App hält den Stand (in Svelte `$state.raw`) */
	stand: (s: PasskeyStand) => void;
	/** Seit 0.10.0; ohne bleibt es beim Knopf */
	vorschlag?: PasskeyVorschlag;
	w?: PasskeyBrowser;
}): PasskeyAnmeldung;
