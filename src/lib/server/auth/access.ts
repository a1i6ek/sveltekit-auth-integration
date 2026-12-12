import type { Session } from './session.ts';
import { decodeJwt } from './tokens.ts';

/**
 * What the signed-in person's access token allows, for pages and actions. The store API checks
 * the same token itself: these spare a page that would fail, they are not the security.
 *
 *   if (hasScope(session, 'store.write')) …   // decide in code
 *   if (hasRole(session, 'support')) …
 *   if (hasGlobalRole(session, 'staff')) …
 *
 * To refuse a page instead, use requireScope and requireRole from guards.ts.
 */

type Claims = {
	scope?: string;
	roles?: unknown;
	global_roles?: unknown;
	exp?: number;
	client_id?: string;
};

function claims(session: Session): Claims {
	try {
		const decoded: Claims = decodeJwt(session.accessToken);
		return decoded;
	} catch {
		return {}; // an opaque access token: fall back to what the token endpoint said
	}
}

/** The scopes granted, from the token, else from the token response. */
export function scopesOf(session: Session | null): string[] {
	if (!session) return [];
	const scope = claims(session).scope ?? session.scope ?? '';
	return scope.split(/\s+/).filter(Boolean);
}

/** A claim holding a list of names; anything else is none. */
const names = (value: unknown): string[] =>
	Array.isArray(value)
		? value.filter((name): name is string => typeof name === 'string' && name !== '')
		: [];

/** This application's roles (`roles`), from the access token, else from the ID token. */
export function rolesOf(session: Session | null): string[] {
	if (!session) return [];
	return names(claims(session).roles ?? session.user.roles);
}

/**
 * Global roles (`global_roles`), the same in every application, from the access token, else
 * from the ID token. Kept apart from `rolesOf`: an application's `admin` is not a global `admin`.
 */
export function globalRolesOf(session: Session | null): string[] {
	if (!session) return [];
	return names(claims(session).global_roles ?? session.user.global_roles);
}

export function hasScope(session: Session | null, ...scopes: string[]): boolean {
	const granted = scopesOf(session);
	return scopes.every((scope) => granted.includes(scope));
}

export function hasGlobalRole(session: Session | null, ...roles: string[]): boolean {
	const held = globalRolesOf(session);
	return roles.some((role) => held.includes(role));
}

export function hasRole(session: Session | null, ...roles: string[]): boolean {
	const held = rolesOf(session);
	return roles.some((role) => held.includes(role));
}

/** How long the current access token and the session have, for display or for deciding to refresh. */
export function tokenStatus(session: Session, now = Date.now()) {
	return {
		accessSecondsLeft: Math.max(0, Math.round((session.accessExpiresAt - now) / 1000)),
		sessionSecondsLeft: Math.max(0, Math.round((session.expiresAt - now) / 1000)),
		canRefresh: Boolean(session.refreshToken),
		refreshCount: session.refreshCount
	};
}
