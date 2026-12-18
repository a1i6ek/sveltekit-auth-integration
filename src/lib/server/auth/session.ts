import { createHash, randomBytes } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { appStorage } from '../storage/app-storage.ts';
import { OAuthError, refreshTokens, type TokenSet } from './client.ts';
import { SESSION_COOKIE, cookieOptions } from './cookies.ts';
import type { IdClaims } from './tokens.ts';

/**
 * Server-side sessions (the BFF pattern): the browser holds only a random cookie; the tokens
 * never leave the server. Kept under the cookie's SHA-256, sealed (app-storage.ts), so the store
 * holds nothing a browser could send and nothing readable without SESSION_SECRET.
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
	/** When the session ends however active it is: the cookie's lifetime too. */
	expiresAt: number;
	refreshedAt?: number;
	refreshCount: number;
};

export const SESSION_LIFETIME = 8 * 60 * 60_000;
const REFRESH_EARLY = 30_000;

/** Refreshes in flight in this process: the refresh token rotates, so one per session at a time.
    Across instances the identity server's reuse grace answers a second refresh with the same
    tokens. */
const refreshing = new Map<string, Promise<void>>();

const hash = (value: string) => createHash('sha256').update(value).digest('base64url');
const sessionKey = (key: string) => `session:${key}`;
const bySid = (sid: string) => `sessions-of-sid:${sid}`;
const bySub = (sub: string) => `sessions-of-sub:${sub}`;

async function save(session: Session) {
	const ttl = session.expiresAt - Date.now();
	if (ttl > 0) await appStorage().set(sessionKey(session.key), session, ttl);
}

export async function createSession(cookies: Cookies, tokens: TokenSet, user: IdClaims) {
	const raw = randomBytes(32).toString('base64url');
	const now = Date.now();
	const session: Session = {
		key: hash(raw),
		user,
		idToken: tokens.id_token,
		accessToken: tokens.access_token,
		accessExpiresAt: now + tokens.expires_in * 1000,
		refreshToken: tokens.refresh_token,
		scope: tokens.scope ?? '',
		createdAt: now,
		expiresAt: now + SESSION_LIFETIME,
		refreshCount: 0
	};
	await save(session);

	// So a back-channel notice can find the sessions it ends.
	const storage = appStorage().raw;
	if (user.sid) await storage.index(bySid(user.sid), session.key, SESSION_LIFETIME);
	if (user.sub) await storage.index(bySub(user.sub), session.key, SESSION_LIFETIME);

	cookies.set(SESSION_COOKIE, raw, { ...cookieOptions, maxAge: SESSION_LIFETIME / 1000 });
	return session;
}

export async function readSession(cookies: Cookies): Promise<Session | null> {
	const raw = cookies.get(SESSION_COOKIE);
	if (!raw) return null;
	const session = await appStorage().get<Session>(sessionKey(hash(raw)));
	if (!session) cookies.delete(SESSION_COOKIE, cookieOptions);
	return session;
}

export async function destroySession(cookies: Cookies, session: Session | null) {
	if (session) await appStorage().raw.delete(sessionKey(session.key));
	cookies.delete(SESSION_COOKIE, cookieOptions);
}

/** Back-channel logout: ends this app's sessions for an identity-server session, or a user. */
export async function destroySessionsFor({ sid, sub }: { sid?: string; sub?: string }) {
	const storage = appStorage().raw;
	const keys = sid
		? await storage.members(bySid(sid))
		: sub
			? await storage.members(bySub(sub))
			: [];
	const live = await liveKeys(keys);
	await storage.delete(...live.map(sessionKey));
	return live.length;
}

/** How many sessions this person has in this app, on any browser. */
export async function sessionsOf(sub: string) {
	return (await liveKeys(await appStorage().raw.members(bySub(sub)))).length;
}

async function liveKeys(keys: string[]) {
	const storage = appStorage().raw;
	const found = await Promise.all(
		keys.map(async (key) => ((await storage.get(sessionKey(key))) ? key : null))
	);
	return found.filter((key): key is string => key !== null);
}

/** The session cannot go on: the person must sign in again, told why. */
export class SessionExpired extends Error {}

/** A live access token for the store API, refreshed (once, shared) when near its end. */
export async function accessToken(session: Session, force = false): Promise<string> {
	if (!force && session.accessExpiresAt - REFRESH_EARLY > Date.now()) return session.accessToken;
	if (!session.refreshToken) {
		await appStorage().raw.delete(sessionKey(session.key));
		throw new SessionExpired('the access token expired and there is no refresh token');
	}

	let inFlight = refreshing.get(session.key);
	if (!inFlight) {
		inFlight = refresh(session).finally(() => refreshing.delete(session.key));
		refreshing.set(session.key, inFlight);
	}
	await inFlight;
	return session.accessToken;
}

async function refresh(session: Session) {
	try {
		const { tokens, claims } = await refreshTokens(session.refreshToken!);
		if (claims) {
			// openid-client checked the new ID token; it must still be the same person.
			if (claims.sub !== session.user.sub) {
				await appStorage().raw.delete(sessionKey(session.key));
				throw new SessionExpired('the refreshed ID token is for someone else');
			}
			session.user = { ...claims, sid: claims.sid ?? session.user.sid };
			session.idToken = tokens.id_token;
		}
		session.accessToken = tokens.access_token;
		session.accessExpiresAt = Date.now() + tokens.expires_in * 1000;
		session.refreshToken = tokens.refresh_token ?? session.refreshToken;
		session.scope = tokens.scope ?? session.scope;
		session.refreshedAt = Date.now();
		session.refreshCount++;
		await save(session);
	} catch (error) {
		// Only the identity server's refusal ends the session. A network failure or a 5xx keeps
		// it: the refresh token may still be good (and, if the server did rotate it, its reuse
		// grace answers the retry with the same successor).
		if (error instanceof SessionExpired) throw error;
		if (!(error instanceof OAuthError) || error.status >= 500) throw error;
		await appStorage().raw.delete(sessionKey(session.key));
		if (error.error === 'invalid_grant') {
			throw new SessionExpired(
				error.description === 'the account is blocked'
					? 'your account has been blocked'
					: `sign-in ended: ${error.description || 'refresh refused'}`
			);
		}
		throw error;
	}
}
