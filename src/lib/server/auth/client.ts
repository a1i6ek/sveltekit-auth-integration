import { APP_URL, CLIENT_ID, CLIENT_SECRET } from '$app/env/private';
import { getDiscovery } from './discovery.ts';

/** The token endpoint's answer (RFC 6749 §5.1). */
export type TokenSet = {
	access_token: string;
	token_type: string;
	expires_in: number;
	scope?: string;
	id_token?: string;
	refresh_token?: string;
};

/** An error the identity server answered with (RFC 6749 §5.2). */
export class OAuthError extends Error {
	constructor(
		readonly status: number,
		readonly error: string,
		readonly description = ''
	) {
		super(description ? `${error}: ${description}` : error);
	}
}

export const callbackUrl = `${APP_URL}/auth/callback`;

const str = (value: unknown, fallback: string) => (typeof value === 'string' ? value : fallback);

/** client_secret_basic: each part form-encoded before joining (RFC 6749 §2.3.1). */
function clientAuthorization() {
	const pair = `${encodeURIComponent(CLIENT_ID)}:${encodeURIComponent(CLIENT_SECRET)}`;
	return `Basic ${Buffer.from(pair).toString('base64')}`;
}

/** Posts a form to the identity server as this client; no Origin, as a server sends. */
export async function post(endpoint: string, params: Record<string, string>) {
	const response = await fetch(endpoint, {
		method: 'POST',
		headers: {
			authorization: clientAuthorization(),
			'content-type': 'application/x-www-form-urlencoded',
			accept: 'application/json'
		},
		body: new URLSearchParams(params)
	});
	const text = await response.text();
	const body = (text ? JSON.parse(text) : {}) as Record<string, unknown>;
	if (!response.ok) {
		throw new OAuthError(
			response.status,
			str(body.error, 'server_error'),
			str(body.error_description, '')
		);
	}
	return body;
}

export async function exchangeCode(code: string, verifier: string): Promise<TokenSet> {
	const config = await getDiscovery();
	return (await post(config.token_endpoint, {
		grant_type: 'authorization_code',
		code,
		redirect_uri: callbackUrl,
		code_verifier: verifier
	})) as TokenSet;
}

export async function refreshTokens(refreshToken: string): Promise<TokenSet> {
	const config = await getDiscovery();
	return (await post(config.token_endpoint, {
		grant_type: 'refresh_token',
		refresh_token: refreshToken
	})) as TokenSet;
}

export async function revoke(token: string, hint: 'refresh_token' | 'access_token') {
	const config = await getDiscovery();
	await post(config.revocation_endpoint, { token, token_type_hint: hint });
}

export async function userinfo(accessToken: string): Promise<Record<string, unknown>> {
	const config = await getDiscovery();
	const response = await fetch(config.userinfo_endpoint, {
		headers: { authorization: `Bearer ${accessToken}`, accept: 'application/json' }
	});
	const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
	if (!response.ok) {
		throw new OAuthError(
			response.status,
			str(body.error, 'userinfo_failed'),
			str(body.error_description, response.headers.get('www-authenticate') ?? '')
		);
	}
	return body;
}

/** RP-initiated logout: where to send the browser to end the identity server's session too. */
export async function endSessionUrl(idToken: string | undefined) {
	const config = await getDiscovery();
	const url = new URL(config.end_session_endpoint);
	if (idToken) url.searchParams.set('id_token_hint', idToken);
	url.searchParams.set('client_id', CLIENT_ID);
	url.searchParams.set('post_logout_redirect_uri', `${APP_URL}/`);
	return url.toString();
}
