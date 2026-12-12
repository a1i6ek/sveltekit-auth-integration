import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

const VERSION = 'v1';

/**
 * Seals values at rest (sessions hold refresh tokens) with AES-256-GCM, under a key derived from
 * the app's secret. Each value is bound to the storage key it is kept under, so a value copied
 * to another key does not open.
 */
export class Sealer {
	private readonly key: Buffer;

	constructor(secret: string) {
		if (secret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters');
		this.key = Buffer.from(hkdfSync('sha256', secret, 'store-web', 'storage seal v1', 32));
	}

	seal(value: string, boundTo: string): string {
		const iv = randomBytes(12);
		const cipher = createCipheriv('aes-256-gcm', this.key, iv);
		cipher.setAAD(Buffer.from(boundTo));
		const body = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
		return [VERSION, iv, cipher.getAuthTag(), body]
			.map((part) => (typeof part === 'string' ? part : part.toString('base64url')))
			.join('.');
	}

	/** The value, or null for anything not sealed by this key for this storage key. */
	open(sealed: string, boundTo: string): string | null {
		const [version, iv, tag, body] = sealed.split('.');
		if (version !== VERSION || !iv || !tag || body === undefined) return null;
		try {
			const decipher = createDecipheriv('aes-256-gcm', this.key, Buffer.from(iv, 'base64url'));
			decipher.setAAD(Buffer.from(boundTo));
			decipher.setAuthTag(Buffer.from(tag, 'base64url'));
			return Buffer.concat([
				decipher.update(Buffer.from(body, 'base64url')),
				decipher.final()
			]).toString('utf8');
		} catch {
			return null;
		}
	}
}
