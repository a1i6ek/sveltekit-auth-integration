import { createHash, randomBytes } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { dev } from '$app/env';
import { CLIENT_ID, SCOPES, STORE_API_RESOURCE, USE_PAR } from '$app/env/private';
import { callbackUrl, post } from './client.ts';
import { LOGIN_COOKIE, cookieOptions } from './cookies.ts';
import { getDiscovery } from './discovery.ts';

/** A sign-in in progress: what the callback must find again. */
export type LoginTransaction = {
	state: string;
	nonce: string;
	verifier: string;
	returnTo: string;
	createdAt: number;
	/** How the request reached the server: pushed first (PAR), or in the authorize URL. */
	method: 'par' | 'query';
};

const LOGIN_LIFETIME = 10 * 60_000;

/** state → transaction, for ten minutes; the browser holds only the state, in a cookie. */
const logins = new Map<string, LoginTransaction>();

const random = (bytes = 32) => randomBytes(bytes).toString('base64url');
const s256 = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');

/**
 * Where to send the browser to sign in: the authorization code flow with PKCE (S256), state,
 * nonce and the API as `resource`. In the URL by default; pushed first (PAR, RFC 9126) when
 * USE_PAR is set or the server requires it.
 */
export async function authorizationUrl(returnTo: string, prompt?: 'login' | 'consent') {
	const config = await getDiscovery();
	const transaction: LoginTransaction = {
		state: random(),
		nonce: random(),
		verifier: random(48),
		returnTo,
		createdAt: Date.now(),
		method: 'query'
	};

	const params: Record<string, string> = {
		response_type: 'code',
		client_id: CLIENT_ID,
		redirect_uri: callbackUrl,
		scope: SCOPES,
		state: transaction.state,
		nonce: transaction.nonce,
		code_challenge: s256(transaction.verifier),
		code_challenge_method: 'S256',
		resource: STORE_API_RESOURCE
	};
	if (prompt) params.prompt = prompt;

	const url = new URL(config.authorization_endpoint);
	const parEndpoint = config.pushed_authorization_request_endpoint;
	const push = parEndpoint && (USE_PAR || config.require_pushed_authorization_requests === true);

	if (push) {
		// The parameters go to the server directly, with the client's credentials; the browser
		// carries only a reference to them.
		const pushed = await post(parEndpoint, params);
		if (typeof pushed.request_uri !== 'string') throw new Error('PAR answered no request_uri');
		url.searchParams.set('client_id', CLIENT_ID);
		url.searchParams.set('request_uri', pushed.request_uri);
		transaction.method = 'par';
	} else {
		for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
	}

	if (dev) console.info(`[sign-in] ${transaction.method.toUpperCase()} ${url.toString()}`);
	return { url: url.toString(), transaction };
}

/** Keeps a sign-in for its callback, bound to this browser by a cookie holding its state. */
export function saveLogin(cookies: Cookies, transaction: LoginTransaction) {
	const now = Date.now();
	for (const [state, t] of logins) if (now - t.createdAt > LOGIN_LIFETIME) logins.delete(state);
	logins.set(transaction.state, transaction);
	cookies.set(LOGIN_COOKIE, transaction.state, { ...cookieOptions, maxAge: LOGIN_LIFETIME / 1000 });
}

/** The sign-in this browser began with this state, taken once; null for any other. */
export function takeLogin(cookies: Cookies, state: string | null): LoginTransaction | null {
	const expected = cookies.get(LOGIN_COOKIE);
	cookies.delete(LOGIN_COOKIE, cookieOptions);
	if (!state || !expected || state !== expected) return null;
	const transaction = logins.get(state);
	logins.delete(state);
	if (!transaction || Date.now() - transaction.createdAt > LOGIN_LIFETIME) return null;
	return transaction;
}
