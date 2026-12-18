import { describe, expect, it, vi } from 'vitest';
import { fakeCookies } from '../testing/cookies.ts';
import { appStorage } from '../storage/app-storage.ts';
import { OAuthError, refreshTokens, type TokenSet } from './client.ts';
import { SESSION_COOKIE } from './cookies.ts';
import {
	SessionExpired,
	accessToken,
	createSession,
	destroySession,
	destroySessionsFor,
	readSession,
	sessionsOf
} from './session.ts';

vi.mock('./client.ts', async (original) => ({
	...(await original<typeof import('./client.ts')>()),
	refreshTokens: vi.fn()
}));
const refresh = vi.mocked(refreshTokens);

const tokens = (overrides: Partial<TokenSet> = {}): TokenSet => ({
	access_token: 'access-1',
	expires_in: 300,
	refresh_token: 'refresh-1',
	id_token: 'id-1',
	scope: 'openid store.read',
	...overrides
});

let sid = 0;
const person = (sub = 'ada') => ({ sub, sid: `sid-${++sid}` });

describe('sessions', () => {
	it('gives the browser only a random, HttpOnly cookie, and finds the session by it', async () => {
		const { cookies, jar } = fakeCookies();
		const session = await createSession(cookies, tokens(), person());

		const cookie = jar.get(SESSION_COOKIE)!;
		expect(cookie.value).toMatch(/^[\w-]{43}$/);
		expect(cookie.value).not.toBe(session.key); // the store keeps its hash
		expect(cookie.options).toMatchObject({ httpOnly: true, sameSite: 'lax', path: '/' });
		expect((await readSession(cookies))?.accessToken).toBe('access-1');
	});

	it('keeps tokens sealed in storage', async () => {
		const { cookies } = fakeCookies();
		const session = await createSession(
			cookies,
			tokens({ refresh_token: 'refresh-secret' }),
			person()
		);
		const stored = await appStorage().raw.get(`session:${session.key}`);
		expect(stored).toMatch(/^v1\./);
		expect(stored).not.toContain('refresh-secret');
	});

	it('forgets a cookie that names no session', async () => {
		const { cookies, jar } = fakeCookies();
		cookies.set(SESSION_COOKIE, 'made-up', { path: '/' });
		expect(await readSession(cookies)).toBeNull();
		expect(jar.has(SESSION_COOKIE)).toBe(false);
	});

	it('ends on sign-out', async () => {
		const { cookies } = fakeCookies();
		const session = await createSession(cookies, tokens(), person());
		await destroySession(cookies, session);
		expect(await readSession(fakeCookies().cookies)).toBeNull();
		await expect(readSession(cookies)).resolves.toBeNull();
	});

	it("ends one identity-server session's sessions by sid, and all of a user's by sub", async () => {
		const ada1 = fakeCookies(),
			ada2 = fakeCookies(),
			bob = fakeCookies();
		const first = person('ada-' + sid);
		const sub = first.sub;
		await createSession(ada1.cookies, tokens(), first);
		await createSession(ada2.cookies, tokens(), person(sub));
		await createSession(bob.cookies, tokens(), person('bob-' + sid));
		expect(await sessionsOf(sub)).toBe(2);

		expect(await destroySessionsFor({ sid: first.sid })).toBe(1);
		expect(await readSession(ada1.cookies)).toBeNull();
		expect(await readSession(ada2.cookies)).not.toBeNull();

		expect(await destroySessionsFor({ sub })).toBe(1);
		expect(await readSession(ada2.cookies)).toBeNull();
		expect(await readSession(bob.cookies)).not.toBeNull();
	});
});

describe('accessToken', () => {
	it('hands out a live token without refreshing', async () => {
		const session = await createSession(fakeCookies().cookies, tokens(), person());
		const calls = refresh.mock.calls.length;
		expect(await accessToken(session)).toBe('access-1');
		expect(refresh.mock.calls.length).toBe(calls);
	});

	it('refreshes once for concurrent requests, and keeps the rotated tokens', async () => {
		const { cookies } = fakeCookies();
		const session = await createSession(cookies, tokens({ expires_in: 10 }), person());
		refresh.mockResolvedValue({
			tokens: tokens({ access_token: 'access-2', refresh_token: 'refresh-2', id_token: undefined }),
			claims: undefined
		});

		const calls = refresh.mock.calls.length;
		const answers = await Promise.all([
			accessToken(session),
			accessToken(session),
			accessToken(session)
		]);
		expect(answers).toEqual(['access-2', 'access-2', 'access-2']);
		expect(refresh.mock.calls.slice(calls)).toEqual([['refresh-1']]);

		const stored = await readSession(cookies);
		expect(stored).toMatchObject({
			accessToken: 'access-2',
			refreshToken: 'refresh-2',
			refreshCount: 1
		});
	});

	it('ends the session when the identity server refuses the refresh', async () => {
		const { cookies } = fakeCookies();
		const session = await createSession(cookies, tokens(), person());
		refresh.mockImplementation(() =>
			Promise.reject(new OAuthError(400, 'invalid_grant', 'the account is blocked'))
		);

		const error = await accessToken(session, true).then(
			() => null,
			(e: unknown) => e
		);
		expect(error).toBeInstanceOf(SessionExpired);
		expect((error as Error).message).toBe('your account has been blocked');
		expect(await readSession(cookies)).toBeNull();
	});

	it.each([
		['the network is down', new TypeError('fetch failed')],
		['the identity server fails', new OAuthError(503, 'temporarily_unavailable')]
	])('keeps the session when %s, for the next try', async (_, failure) => {
		const { cookies } = fakeCookies();
		const session = await createSession(cookies, tokens(), person());
		refresh.mockImplementationOnce(() => Promise.reject(failure));
		await expect(accessToken(session, true)).rejects.toBe(failure);
		expect((await readSession(cookies))?.refreshToken).toBe('refresh-1');

		refresh.mockResolvedValueOnce({
			tokens: tokens({ access_token: 'access-2', refresh_token: 'refresh-2' }),
			claims: undefined
		});
		expect(await accessToken(session, true)).toBe('access-2');
	});

	it('ends the session when a refreshed ID token names someone else', async () => {
		const { cookies } = fakeCookies();
		const session = await createSession(cookies, tokens(), person('ada'));
		refresh.mockResolvedValue({
			tokens: tokens({ access_token: 'access-2' }),
			claims: { sub: 'eve' }
		});

		await expect(accessToken(session, true)).rejects.toThrow(/someone else/);
		expect(await readSession(cookies)).toBeNull();
	});

	it('ends the session when there is nothing to refresh with', async () => {
		const { cookies } = fakeCookies();
		const session = await createSession(cookies, tokens({ refresh_token: undefined }), person());
		const calls = refresh.mock.calls.length;
		await expect(accessToken(session, true)).rejects.toBeInstanceOf(SessionExpired);
		expect(refresh.mock.calls.length).toBe(calls);
		expect(await readSession(cookies)).toBeNull();
	});
});
