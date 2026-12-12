import type { Cookies } from '@sveltejs/kit';
import * as client from 'openid-client';
import { dev } from '$app/env';
import { SCOPES, STORE_API_RESOURCE, USE_PAR } from '$app/env/private';
import { callbackUrl } from './client.ts';
import { LOGIN_COOKIE, cookieOptions } from './cookies.ts';
import { getConfig } from './discovery.ts';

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

/**
 * Where to send the browser to sign in: the authorization code flow with PKCE (S256), state,
 * nonce and the API as `resource`. In the URL by default; pushed first (PAR, RFC 9126) when
 * USE_PAR is set or the server requires it.
 */
export async function authorizationUrl(returnTo: string, prompt?: 'login' | 'consent') {
	const config = await getConfig();
	const metadata = config.serverMetadata();
	const transaction: LoginTransaction = {
		state: client.randomState(),
		nonce: client.randomNonce(),
		verifier: client.randomPKCECodeVerifier(),
		returnTo,
		createdAt: Date.now(),
		method: 'query'
	};

	const params: Record<string, string> = {
		redirect_uri: callbackUrl,
		scope: SCOPES,
		state: transaction.state,
		nonce: transaction.nonce,
		code_challenge: await client.calculatePKCECodeChallenge(transaction.verifier),
		code_challenge_method: 'S256',
		resource: STORE_API_RESOURCE,
		...(prompt && { prompt })
	};

	const push =
		metadata.pushed_authorization_request_endpoint !== undefined &&
		(USE_PAR || metadata.require_pushed_authorization_requests === true);
	if (push) transaction.method = 'par';

	// PAR sends the parameters to the server with the client's credentials, and the browser
	// carries only a reference; otherwise they all go in the URL.
	const url = push
		? await client.buildAuthorizationUrlWithPAR(config, params)
		: client.buildAuthorizationUrl(config, params);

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
