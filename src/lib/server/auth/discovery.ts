import * as jose from 'jose';
import { ISSUER } from '$app/env/private';

/** The identity server's endpoints, as its discovery document names them. */
export type Discovery = {
	issuer: string;
	authorization_endpoint: string;
	token_endpoint: string;
	userinfo_endpoint: string;
	end_session_endpoint: string;
	revocation_endpoint: string;
	jwks_uri: string;
	pushed_authorization_request_endpoint?: string;
	require_pushed_authorization_requests?: boolean;
	authorization_response_iss_parameter_supported?: boolean;
};

/** What this app accepts a signature from; never `none` or a shared secret. */
export const SIGNING_ALGORITHMS = ['RS256', 'PS256', 'ES256'];

let discovery: Promise<Discovery> | undefined;
let keys: ReturnType<typeof jose.createRemoteJWKSet> | undefined;

/** The discovery document, fetched once, refused unless it names the issuer we trust. */
export function getDiscovery(): Promise<Discovery> {
	discovery ??= (async () => {
		const response = await fetch(`${ISSUER}/.well-known/openid-configuration`);
		if (!response.ok) throw new Error(`discovery failed: ${response.status}`);
		const document = (await response.json()) as Discovery;
		if (document.issuer !== ISSUER) {
			throw new Error(`discovery names issuer ${document.issuer}, expected ${ISSUER}`);
		}
		return document;
	})().catch((error: unknown) => {
		discovery = undefined; // try again on the next request
		throw error;
	});
	return discovery;
}

/** The issuer's signing keys; jose refetches them when a token names a key it has not seen. */
export async function signingKeys() {
	keys ??= jose.createRemoteJWKSet(new URL((await getDiscovery()).jwks_uri));
	return keys;
}
