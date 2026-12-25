import type { Page } from '@playwright/test';
/** Virtueller Authenticator (nur Chromium); vor dem Laden der Seite einschalten, Seite unter localhost */
export declare function passkeyGeraet(page: Page): Promise<{
	/** Genau dieser Passkey liegt im Gerät; `kennung` kommt beim Server als `userHandle` an */
	legen(kennung: string, rpId?: string): Promise<void>;
	/** Gerät ohne Passkey: Anmelden bricht ab, wie weggewischt */
	leeren(): Promise<void>;
}>;
