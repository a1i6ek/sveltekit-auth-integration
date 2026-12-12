import * as client from 'openid-client';
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { fakeCookies } from '../testing/cookies.ts';
import { authorizationUrl, saveLogin, takeLogin, type LoginTransaction } from './authorize.ts';
import { LOGIN_COOKIE } from './cookies.ts';

vi.mock('./discovery.ts', () => ({
	getConfig: () =>
		Promise.resolve(
			new client.Configuration(
				{
					issuer: 'https://id.test',
					authorization_endpoint: 'https://id.test/oauth2/authorize',
					pushed_authorization_request_endpoint: 'https://id.test/oauth2/par'
				},
				'test-client',
				'test-secret'
			)
		)
}));

const transaction = (state: string): LoginTransaction => ({
	state,
	nonce: 'n',
	verifier: 'v',
	returnTo: '/cart'
});

describe('authorizationUrl', () => {
	it('puts the whole request in the URL, with PKCE S256, state, nonce and resource', async () => {
		const { url, transaction } = await authorizationUrl('/cart');
		const query = new URL(url).searchParams;

		expect(url).toMatch(/^https:\/\/id\.test\/oauth2\/authorize\?/);
		expect(Object.fromEntries(query)).toMatchObject({
			response_type: 'code',
			client_id: 'test-client',
			redirect_uri: 'http://localhost:5180/auth/callback',
			state: transaction.state,
			nonce: transaction.nonce,
			code_challenge_method: 'S256',
			resource: 'http://localhost:8081'
		});
		expect(query.get('code_challenge')).toBe(
			createHash('sha256').update(transaction.verifier).digest('base64url')
		);
		expect(query.has('request_uri')).toBe(false);
		expect(query.has('prompt')).toBe(false);
	});

	it('makes each sign-in its own state, nonce and verifier', async () => {
		const [a, b] = await Promise.all([authorizationUrl('/'), authorizationUrl('/')]);
		expect(a.transaction.state).not.toBe(b.transaction.state);
		expect(a.transaction.nonce).not.toBe(b.transaction.nonce);
		expect(a.transaction.verifier).not.toBe(b.transaction.verifier);
	});

	it('asks to sign in afresh when told', async () => {
		const { url } = await authorizationUrl('/', 'login');
		expect(new URL(url).searchParams.get('prompt')).toBe('login');
	});
});

describe('sign-ins waiting for their callback', () => {
	it('come back once, to the browser that began them', async () => {
		const { cookies, jar } = fakeCookies();
		await saveLogin(cookies, transaction('s-1'));
		expect(jar.get(LOGIN_COOKIE)?.options).toMatchObject({ httpOnly: true, sameSite: 'lax' });

		expect(await takeLogin(cookies, 's-1')).toEqual(transaction('s-1'));
		expect(jar.has(LOGIN_COOKIE)).toBe(false);
		expect(await takeLogin(cookies, 's-1')).toBeNull();
	});

	it('do not come back to another browser, even with the right state', async () => {
		await saveLogin(fakeCookies().cookies, transaction('s-2'));
		expect(await takeLogin(fakeCookies().cookies, 's-2')).toBeNull();
	});

	it("do not come back for another sign-in's state", async () => {
		const { cookies } = fakeCookies();
		await saveLogin(cookies, transaction('s-3'));
		expect(await takeLogin(cookies, 'forged')).toBeNull();
	});
});
