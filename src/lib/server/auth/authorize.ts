import type { Cookies } from '@sveltejs/kit';
import * as client from 'openid-client';
import { dev } from '$app/env';
import { SCOPES, STORE_API_RESOURCE } from '$app/env/private';
import { appStorage } from '../storage/app-storage.ts';
import { callbackUrl } from './client.ts';
import { LOGIN_COOKIE, cookieOptions } from './cookies.ts';
import { getConfig } from './discovery.ts';

/** A sign-in in progress: what the callback must find again. */
export type LoginTransaction = {
	state: string;
	nonce: string;
	verifier: string;
	returnTo: string;
};

export const LOGIN_LIFETIME = 10 * 60_000;

const loginKey = (state: string) => `login:${state}`;

/**
 * Where to send the browser to sign in: the authorization code flow with PKCE (S256), state,
 * nonce and the API as `resource`, every parameter in the authorize URL.
 */
export async function authorizationUrl(returnTo: string, prompt?: 'login' | 'consent') {
	const config = await getConfig();
	const transaction: LoginTransaction = {
		state: client.randomState(),
		nonce: client.randomNonce(),
		verifier: client.randomPKCECodeVerifier(),
		returnTo
	};

	const url = client.buildAuthorizationUrl(config, {
		redirect_uri: callbackUrl,
		scope: SCOPES,
		state: transaction.state,
		nonce: transaction.nonce,
		code_challenge: await client.calculatePKCECodeChallenge(transaction.verifier),
		code_challenge_method: 'S256',
		resource: STORE_API_RESOURCE,
		...(prompt && { prompt })
	});

	if (dev) console.info(`[sign-in] ${url.toString()}`);
	return { url: url.toString(), transaction };
}

/** Keeps a sign-in for its callback, bound to this browser by a cookie holding its state. */
export async function saveLogin(cookies: Cookies, transaction: LoginTransaction) {
	await appStorage().set(loginKey(transaction.state), transaction, LOGIN_LIFETIME);
	cookies.set(LOGIN_COOKIE, transaction.state, { ...cookieOptions, maxAge: LOGIN_LIFETIME / 1000 });
}

/** The sign-in this browser began with this state, taken once; null for any other. */
export async function takeLogin(
	cookies: Cookies,
	state: string | null
): Promise<LoginTransaction | null> {
	const expected = cookies.get(LOGIN_COOKIE);
	cookies.delete(LOGIN_COOKIE, cookieOptions);
	if (!state || !expected || state !== expected) return null;
	return appStorage().take<LoginTransaction>(loginKey(state));
}
