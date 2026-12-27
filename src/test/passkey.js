// Passkeys in Klicktests: ein virtueller Authenticator (nur Chromium, über CDP), der immer zustimmt wie
// Face ID oder ein Fingerabdruck – mit `zustimmen: false` erst auf Wunsch: Wer den Passkey im Feld vorschlägt
// (`vorschlag`), braucht das, sonst wählt er dort von selbst. Vor dem Laden der Seite einschalten. Passkeys brauchen eine Domain – die
// Tests laufen dafür unter http://localhost, nie unter 127.0.0.1.
import { generateKeyPairSync, randomBytes } from 'node:crypto';

export async function passkeyGeraet(page, { zustimmen: anfangs = true } = {}) {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: {
			protocol: 'ctap2',
			transport: 'internal',
			hasResidentKey: true,
			hasUserVerification: true,
			isUserVerified: true,
			automaticPresenceSimulation: anfangs
		}
	});
	const zustimmen = (enabled) =>
		cdp.send('WebAuthn.setAutomaticPresenceSimulation', { authenticatorId, enabled });
	return {
		zustimmen,
		async bestaetigen(knopf) {
			// Erst wenn er frei ist, wartet auch die Abfrage im Feld schon: Begönne sie danach, wählte das Gerät dort
			await knopf.click({ trial: true });
			await zustimmen(true);
			await knopf.click();
			await zustimmen(false);
		},
		async legen(kennung, rpId = 'localhost') {
			await cdp.send('WebAuthn.clearCredentials', { authenticatorId });
			const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
			await cdp.send('WebAuthn.addCredential', {
				authenticatorId,
				credential: {
					credentialId: randomBytes(32).toString('base64'),
					isResidentCredential: true,
					rpId,
					privateKey: privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'),
					userHandle: Buffer.from(kennung).toString('base64'),
					signCount: 0
				}
			});
		},
		async leeren() {
			await cdp.send('WebAuthn.clearCredentials', { authenticatorId });
		},
		async passkeys() {
			const { credentials } = await cdp.send('WebAuthn.getCredentials', { authenticatorId });
			return credentials.map((c) => c.credentialId);
		}
	};
}
