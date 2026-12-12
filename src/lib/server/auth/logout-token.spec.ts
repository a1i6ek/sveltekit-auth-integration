import * as jose from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';
import { checkLogoutToken } from './logout-token.ts';

const expected = { issuer: 'https://id.test', audience: 'store-web', algorithms: ['RS256'] };
const EVENT = 'http://schemas.openid.net/event/backchannel-logout';

let key: jose.CryptoKey;
let publicKey: jose.CryptoKey;
let strangerKey: jose.CryptoKey;

beforeAll(async () => {
	({ privateKey: key, publicKey } = await jose.generateKeyPair('RS256'));
	({ privateKey: strangerKey } = await jose.generateKeyPair('RS256'));
});

type Change = {
	claims?: Record<string, unknown>;
	drop?: string[];
	typ?: string;
	signWith?: 'stranger';
	issuedAt?: number;
};

async function logoutToken({
	claims = {},
	drop = [],
	typ = 'logout+jwt',
	signWith,
	issuedAt
}: Change = {}) {
	const payload: Record<string, unknown> = {
		sid: 'sid-1',
		sub: 'ada',
		jti: 'jti-1',
		events: { [EVENT]: {} },
		...claims
	};
	for (const name of drop) delete payload[name];
	return new jose.SignJWT(payload)
		.setProtectedHeader({ alg: 'RS256', typ })
		.setIssuer(expected.issuer)
		.setAudience((claims.aud as string) ?? expected.audience)
		.setIssuedAt(issuedAt ?? Math.floor(Date.now() / 1000))
		.sign(signWith === 'stranger' ? strangerKey : key);
}

describe('checkLogoutToken', () => {
	it('answers the session and user a good token ends', async () => {
		expect(await checkLogoutToken(await logoutToken(), publicKey, expected)).toEqual({
			sid: 'sid-1',
			sub: 'ada',
			jti: 'jti-1'
		});
	});

	it('takes a token naming only the user', async () => {
		const target = await checkLogoutToken(
			await logoutToken({ drop: ['sid'] }),
			publicKey,
			expected
		);
		expect(target).toMatchObject({ sid: undefined, sub: 'ada' });
	});

	it.each<[string, Change]>([
		['signed by another key', { signWith: 'stranger' }],
		['typed as an ID token', { typ: 'JWT' }],
		['for another client', { claims: { aud: 'someone-else' } }],
		['without the logout event', { drop: ['events'] }],
		['with another event', { claims: { events: { 'urn:other': {} } } }],
		['carrying a nonce', { claims: { nonce: 'n' } }],
		['naming neither a session nor a user', { drop: ['sid', 'sub'] }],
		['without a jti', { drop: ['jti'] }],
		[
			'older than ten minutes and the clock tolerance',
			{ issuedAt: Math.floor(Date.now() / 1000) - 12 * 60 }
		]
	])('refuses a token %s', async (_, change) => {
		await expect(
			checkLogoutToken(await logoutToken(change), publicKey, expected)
		).rejects.toThrow();
	});

	it('refuses an unsigned token', async () => {
		const unsigned = new jose.UnsecuredJWT({ sid: 'sid-1', jti: 'j', events: { [EVENT]: {} } })
			.setIssuer(expected.issuer)
			.setAudience(expected.audience)
			.setIssuedAt()
			.encode();
		await expect(checkLogoutToken(unsigned, publicKey, expected)).rejects.toThrow();
	});
});
