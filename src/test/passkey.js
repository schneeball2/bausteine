// Passkeys in Klicktests: ein virtueller Authenticator (nur Chromium, über CDP), der immer zustimmt wie
// Face ID oder ein Fingerabdruck. Vor dem Laden der Seite einschalten. Passkeys brauchen eine Domain – die
// Tests laufen dafür unter http://localhost, nie unter 127.0.0.1.
import { generateKeyPairSync, randomBytes } from 'node:crypto';

export async function passkeyGeraet(page) {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: {
			protocol: 'ctap2',
			transport: 'internal',
			hasResidentKey: true,
			hasUserVerification: true,
			isUserVerified: true,
			automaticPresenceSimulation: true
		}
	});
	return {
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
		}
	};
}
