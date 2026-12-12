import * as client from 'openid-client';
import * as jose from 'jose';
import { CLIENT_ID, CLIENT_SECRET, ISSUER } from '$app/env/private';

/** What this app accepts a signature from; never `none` or a shared secret. */
export const SIGNING_ALGORITHMS = ['RS256', 'PS256', 'ES256'];

/** Plain http only for an identity server on this machine: anywhere else, tokens need TLS. */
function isLoopback(url: URL) {
	return ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
}

let config: Promise<client.Configuration> | undefined;
let keys: ReturnType<typeof jose.createRemoteJWKSet> | undefined;

/**
 * The identity server as openid-client knows it: its discovery document (whose issuer must be
 * ISSUER), this client's id, and client_secret_basic. ID tokens have their signatures checked
 * too, not only trusted for arriving over TLS.
 */
export function getConfig(): Promise<client.Configuration> {
	config ??= (async () => {
		const issuer = new URL(ISSUER);
		if (issuer.protocol !== 'https:' && !isLoopback(issuer)) {
			throw new Error(`ISSUER must be https unless it is on this machine: ${ISSUER}`);
		}
		const found = await client.discovery(
			issuer,
			CLIENT_ID,
			undefined,
			client.ClientSecretBasic(CLIENT_SECRET),
			{
				execute: [
					client.enableNonRepudiationChecks,
					...(issuer.protocol === 'http:' ? [client.allowInsecureRequests] : [])
				]
			}
		);
		// This app sends its requests in the authorize URL: say so plainly rather than fail later.
		if (found.serverMetadata().require_pushed_authorization_requests) {
			throw new Error('the identity server requires pushed authorization requests (PAR)');
		}
		return found;
	})().catch((error: unknown) => {
		config = undefined; // try again on the next request
		throw error;
	});
	return config;
}

/** The issuer's signing keys, for the logout tokens openid-client does not handle. */
export async function signingKeys() {
	keys ??= jose.createRemoteJWKSet(new URL((await getConfig()).serverMetadata().jwks_uri!));
	return keys;
}
