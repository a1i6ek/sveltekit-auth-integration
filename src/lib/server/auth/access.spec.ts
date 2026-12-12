import { describe, expect, it } from 'vitest';
import * as jose from 'jose';
import {
	globalRolesOf,
	hasGlobalRole,
	hasRole,
	hasScope,
	rolesOf,
	scopesOf,
	tokenStatus
} from './access.ts';
import { requireGlobalRole, requireRole, requireScope } from './guards.ts';
import type { Session } from './session.ts';

/** An unsigned JWT: these helpers only read a token this app took from the token endpoint. */
const jwt = (claims: Record<string, unknown>) => new jose.UnsecuredJWT(claims).encode();

const session = (
	accessClaims: Record<string, unknown> | string,
	extra: Partial<Session> = {}
): Session => ({
	key: 'k',
	user: { sub: 'ada', roles: ['from-id-token'] },
	idToken: 'id',
	accessToken: typeof accessClaims === 'string' ? accessClaims : jwt(accessClaims),
	accessExpiresAt: 1_000_000 + 300_000,
	refreshToken: 'rt',
	scope: 'openid from-token-response',
	createdAt: 1_000_000,
	expiresAt: 1_000_000 + 8 * 3600_000,
	refreshedAt: 1_000_000,
	refreshCount: 2,
	...extra
});

const event = (s: Session | null) => ({
	locals: { session: s },
	url: new URL('http://localhost/admin?tab=1')
});

const status = (fn: () => unknown) => {
	try {
		fn();
		return 'passed';
	} catch (e) {
		return (e as { status?: number; location?: string }).status;
	}
};

describe('scopes and roles', () => {
	it('reads them from the access token', () => {
		const s = session({ scope: 'openid store.read  store.write', roles: ['store-admin'] });
		expect(scopesOf(s)).toEqual(['openid', 'store.read', 'store.write']);
		expect(rolesOf(s)).toEqual(['store-admin']);
	});

	it('falls back to the token response and the ID token for an opaque token', () => {
		const s = session('opaque-token');
		expect(scopesOf(s)).toEqual(['openid', 'from-token-response']);
		expect(rolesOf(s)).toEqual(['from-id-token']);
	});

	it('ignores roles that are not a list of strings', () => {
		expect(rolesOf(session({ roles: 'store-admin' }, { user: { sub: 'ada' } }))).toEqual([]);
		expect(rolesOf(session({ roles: ['a', 7, null] }))).toEqual(['a']);
	});

	it('needs every scope but any one role', () => {
		const s = session({ scope: 'store.read store.write', roles: ['support'] });
		expect(hasScope(s, 'store.read', 'store.write')).toBe(true);
		expect(hasScope(s, 'store.read', 'admin')).toBe(false);
		expect(hasScope(s, 'store')).toBe(false);
		expect(hasRole(s, 'store-admin', 'support')).toBe(true);
		expect(hasRole(s, 'store-admin')).toBe(false);
	});

	it('keeps global roles apart from the application roles', () => {
		const s = session({ roles: ['admin'], global_roles: ['staff', 7, ''] });
		expect(globalRolesOf(s)).toEqual(['staff']);
		expect(hasGlobalRole(s, 'staff')).toBe(true);
		expect(hasGlobalRole(s, 'admin')).toBe(false); // an application's admin is not a global one
		expect(hasRole(s, 'staff')).toBe(false);
		expect(
			globalRolesOf(session('opaque', { user: { sub: 'ada', global_roles: ['staff'] } }))
		).toEqual(['staff']);
	});

	it('gives nobody anything without a session', () => {
		expect(scopesOf(null)).toEqual([]);
		expect(hasScope(null, 'openid')).toBe(false);
		expect(hasRole(null, 'x')).toBe(false);
	});
});

describe('requireScope and requireRole', () => {
	const s = session({ scope: 'store.read', roles: ['support'] });

	it('let the session through when it has what is needed', () => {
		expect(requireScope(event(s), 'store.read')).toBe(s);
		expect(requireRole(event(s), 'store-admin', 'support')).toBe(s);
	});

	it('answer 403 when it does not', () => {
		expect(status(() => requireScope(event(s), 'store.write'))).toBe(403);
		expect(status(() => requireRole(event(s), 'store-admin'))).toBe(403);
		expect(status(() => requireGlobalRole(event(s), 'support'))).toBe(403);
	});

	it('send someone signed out to sign in, coming back here', () => {
		try {
			requireScope(event(null), 'store.read');
			expect.unreachable();
		} catch (e) {
			expect(e).toMatchObject({ status: 303, location: '/auth/login?returnTo=%2Fadmin%3Ftab%3D1' });
		}
	});
});

describe('tokenStatus', () => {
	it('counts down and never below zero', () => {
		const s = session({});
		expect(tokenStatus(s, 1_000_000)).toEqual({
			accessSecondsLeft: 300,
			sessionSecondsLeft: 8 * 3600,
			canRefresh: true,
			refreshCount: 2
		});
		expect(tokenStatus(s, 1_000_000 + 400_000).accessSecondsLeft).toBe(0);
		expect(tokenStatus(session({}, { refreshToken: undefined })).canRefresh).toBe(false);
	});
});
