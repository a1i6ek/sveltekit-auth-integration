import * as jose from 'jose';
import { CLIENT_ID, ISSUER } from '$app/env/private';
import { SIGNING_ALGORITHMS, signingKeys } from './discovery.ts';

export type IdClaims = jose.JWTPayload & {
	sid?: string;
	name?: string;
	given_name?: string;
	family_name?: string;
	preferred_username?: string;
	email?: string;
	email_verified?: boolean;
	phone_number?: string;
	phone_number_verified?: boolean;
	roles?: string[];
	global_roles?: string[];
	auth_time?: number;
	amr?: string[];
	nonce?: string;
	azp?: string;
};

/** OpenID Connect Core §3.1.3.7: signature, iss, aud, exp, azp, and the nonce we sent. */
export async function verifyIdToken(idToken: string, nonce?: string): Promise<IdClaims> {
	const { payload } = await jose.jwtVerify<IdClaims>(idToken, await signingKeys(), {
		issuer: ISSUER,
		audience: CLIENT_ID,
		algorithms: SIGNING_ALGORITHMS,
		clockTolerance: 60
	});
	if (nonce !== undefined && payload.nonce !== nonce) throw new Error('the ID token nonce differs');
	if (Array.isArray(payload.aud) && payload.aud.length > 1 && payload.azp !== CLIENT_ID) {
		throw new Error('the ID token azp is not this client');
	}
	return payload;
}

const BACKCHANNEL_EVENT = 'http://schemas.openid.net/event/backchannel-logout';
const LOGOUT_TOKEN_MEMORY = 15 * 60_000;
const seenLogoutTokens = new Map<string, number>();

/** OpenID Connect Back-Channel Logout §2.6. Answers the session (sid) or user (sub) it ends. */
export async function verifyLogoutToken(token: string) {
	const { payload } = await jose.jwtVerify<IdClaims & { events?: Record<string, unknown> }>(
		token,
		await signingKeys(),
		{
			issuer: ISSUER,
			audience: CLIENT_ID,
			algorithms: SIGNING_ALGORITHMS,
			typ: 'logout+jwt',
			clockTolerance: 60,
			maxTokenAge: '10 minutes'
		}
	);
	if (!payload.events || typeof payload.events[BACKCHANNEL_EVENT] !== 'object') {
		throw new Error('not a back-channel logout token');
	}
	if ('nonce' in payload) throw new Error('a logout token carries no nonce');
	if (!payload.sid && !payload.sub) throw new Error('a logout token names a sid or a sub');
	if (!payload.jti) throw new Error('a logout token has a jti');

	// The same notice may come twice: handling it again is harmless, but a replay is noted.
	const now = Date.now();
	for (const [jti, at] of seenLogoutTokens)
		if (now - at > LOGOUT_TOKEN_MEMORY) seenLogoutTokens.delete(jti);
	const replay = seenLogoutTokens.has(payload.jti);
	seenLogoutTokens.set(payload.jti, now);

	return { sid: payload.sid, sub: payload.sub, replay };
}

/** Reads a token's claims without checking it: only for a token this app got straight from the
    token endpoint, or to show one. */
export const decodeJwt = (token: string) => jose.decodeJwt(token);
export const decodeHeader = (token: string) => jose.decodeProtectedHeader(token);
