import { createHash, randomBytes } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import type { LoginTransaction } from './authorize.ts';
import { OAuthError, refreshTokens, type TokenSet } from './client.ts';
import { SESSION_COOKIE, cookieOptions } from './cookies.ts';
import { verifyIdToken, type IdClaims } from './tokens.ts';

/**
 * Server-side sessions (the BFF pattern): the browser holds only a random cookie; the tokens
 * never leave this process. Kept by the cookie's SHA-256, so the map holds nothing a browser
 * could send. In memory, so a restart signs everyone out.
 */
export type Session = {
	key: string;
	user: IdClaims;
	idToken?: string;
	accessToken: string;
	accessExpiresAt: number;
	refreshToken?: string;
	scope: string;
	createdAt: number;
	/** How the sign-in request reached the identity server. */
	signInMethod: LoginTransaction['method'];
	refreshedAt?: number;
	refreshCount: number;
	/** A refresh in flight: the token rotates, so concurrent requests must share one. */
	refreshing?: Promise<void>;
};

const IDLE_LIMIT = 8 * 60 * 60_000;
const REFRESH_EARLY = 30_000;

const sessions = new Map<string, Session>();

const hash = (value: string) => createHash('sha256').update(value).digest('base64url');

export function createSession(
	cookies: Cookies,
	tokens: TokenSet,
	user: IdClaims,
	signInMethod: LoginTransaction['method']
) {
	const raw = randomBytes(32).toString('base64url');
	const session: Session = {
		key: hash(raw),
		user,
		idToken: tokens.id_token,
		accessToken: tokens.access_token,
		accessExpiresAt: Date.now() + tokens.expires_in * 1000,
		refreshToken: tokens.refresh_token,
		scope: tokens.scope ?? '',
		createdAt: Date.now(),
		signInMethod,
		refreshCount: 0
	};
	sessions.set(session.key, session);
	cookies.set(SESSION_COOKIE, raw, { ...cookieOptions, maxAge: IDLE_LIMIT / 1000 });
	return session;
}

export function readSession(cookies: Cookies): Session | null {
	const raw = cookies.get(SESSION_COOKIE);
	if (!raw) return null;
	const session = sessions.get(hash(raw));
	if (!session) {
		cookies.delete(SESSION_COOKIE, cookieOptions);
		return null;
	}
	return session;
}

export function destroySession(cookies: Cookies, session: Session | null) {
	if (session) sessions.delete(session.key);
	cookies.delete(SESSION_COOKIE, cookieOptions);
}

/** Back-channel logout: ends this app's sessions for an identity-server session, or a user. */
export function destroySessionsFor({ sid, sub }: { sid?: string; sub?: string }) {
	let ended = 0;
	for (const [key, session] of sessions) {
		if (sid ? session.user.sid === sid : session.user.sub === sub) {
			sessions.delete(key);
			ended++;
		}
	}
	return ended;
}

export function sessionCount() {
	return sessions.size;
}

/** The session cannot go on: the person must sign in again, told why. */
export class SessionExpired extends Error {}

/** A live access token for the store API, refreshed (once, shared) when near its end. */
export async function accessToken(session: Session, force = false): Promise<string> {
	if (!force && session.accessExpiresAt - REFRESH_EARLY > Date.now()) return session.accessToken;
	if (!session.refreshToken) {
		sessions.delete(session.key);
		throw new SessionExpired('the access token expired and there is no refresh token');
	}

	session.refreshing ??= refresh(session).finally(() => {
		session.refreshing = undefined;
	});
	await session.refreshing;
	return session.accessToken;
}

async function refresh(session: Session) {
	try {
		const tokens = await refreshTokens(session.refreshToken!);
		if (tokens.id_token) {
			// No nonce on a refreshed ID token; it must still be the same person.
			const claims = await verifyIdToken(tokens.id_token);
			if (claims.sub !== session.user.sub)
				throw new Error('the refreshed ID token is for someone else');
			session.user = { ...claims, sid: claims.sid ?? session.user.sid };
			session.idToken = tokens.id_token;
		}
		session.accessToken = tokens.access_token;
		session.accessExpiresAt = Date.now() + tokens.expires_in * 1000;
		session.refreshToken = tokens.refresh_token ?? session.refreshToken;
		session.scope = tokens.scope ?? session.scope;
		session.refreshedAt = Date.now();
		session.refreshCount++;
	} catch (error) {
		sessions.delete(session.key);
		if (error instanceof OAuthError && error.error === 'invalid_grant') {
			throw new SessionExpired(
				error.description === 'the account is blocked'
					? 'your account has been blocked'
					: `sign-in ended: ${error.description || 'refresh refused'}`
			);
		}
		throw error;
	}
}
