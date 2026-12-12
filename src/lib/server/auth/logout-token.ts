import * as jose from 'jose';

const BACKCHANNEL_EVENT = 'http://schemas.openid.net/event/backchannel-logout';

export type LogoutTarget = { sid?: string; sub?: string; jti: string };

/**
 * OpenID Connect Back-Channel Logout 1.0 §2.6: typ logout+jwt, the signature, iss, aud, iat
 * (at most `maxAge` old), the logout event, no nonce, a sid or a sub, and a jti.
 */
export async function checkLogoutToken(
	token: string,
	keys: jose.JWTVerifyGetKey | jose.CryptoKey,
	expected: { issuer: string; audience: string; algorithms: string[]; maxAge?: string }
): Promise<LogoutTarget> {
	const { payload } = await jose.jwtVerify(token, keys as jose.JWTVerifyGetKey, {
		issuer: expected.issuer,
		audience: expected.audience,
		algorithms: expected.algorithms,
		typ: 'logout+jwt',
		clockTolerance: 60,
		maxTokenAge: expected.maxAge ?? '10 minutes'
	});

	const events = payload.events as Record<string, unknown> | undefined;
	if (!events || typeof events[BACKCHANNEL_EVENT] !== 'object') {
		throw new Error('not a back-channel logout token');
	}
	if ('nonce' in payload) throw new Error('a logout token carries no nonce');
	const sid = typeof payload.sid === 'string' ? payload.sid : undefined;
	if (!sid && !payload.sub) throw new Error('a logout token names a sid or a sub');
	if (!payload.jti) throw new Error('a logout token has a jti');

	return { sid, sub: payload.sub, jti: payload.jti };
}
