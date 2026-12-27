import type { Locator, Page } from '@playwright/test';
/** Virtueller Authenticator (nur Chromium); vor dem Laden der Seite einschalten, Seite unter localhost */
export declare function passkeyGeraet(
	page: Page,
	/** `zustimmen: false`: erst auf Wunsch – nötig, wenn die App den Passkey im Feld vorschlägt */
	o?: { zustimmen?: boolean }
): Promise<{
	/** Gilt für Abfragen, die danach beginnen; mit `true` wählt das Gerät auch im Feld von selbst */
	zustimmen(an: boolean): Promise<void>;
	/** Antippen und zustimmen; was danach von selbst wartet, bekommt keine Zustimmung */
	bestaetigen(knopf: Locator): Promise<void>;
	/** Genau dieser Passkey liegt im Gerät; `kennung` kommt beim Server als `userHandle` an */
	legen(kennung: string, rpId?: string): Promise<void>;
	/** Gerät ohne Passkey: Anmelden bricht ab, wie weggewischt */
	leeren(): Promise<void>;
	/** Welche Passkeys im Gerät liegen (credentialId) */
	passkeys(): Promise<string[]>;
}>;
