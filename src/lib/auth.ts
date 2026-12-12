/**
 * Helpers for components and universal code: safe in the browser, they hold no token or secret.
 * The signed-in user reaches pages as `data.user` from the root layout (CurrentUser).
 *
 *   {#if can(data.user, { scope: 'store.write' })} <button>Order</button> {/if}
 *   <a href={loginHref(page.url)}>Sign in</a>
 *
 * Hiding a button is a courtesy: the server checks again, and the store API checks the token.
 */

/** The signed-in user as the layout shares them with every page. */
export interface CurrentUser {
	sub: string;
	name: string;
	email?: string;
	scopes: string[];
	/** This application's roles. */
	roles: string[];
	/** Global roles, the same everywhere; never mixed with `roles`. */
	globalRoles: string[];
	isAdmin: boolean;
}

/** The profile claims a name can come from (ID token or userinfo). */
export interface NameClaims {
	name?: string;
	given_name?: string;
	family_name?: string;
	preferred_username?: string;
	email?: string;
	phone_number?: string;
}

/** The best name to greet someone by, in order: name, given and family name, username, email, phone. */
export function displayName(claims: NameClaims | null | undefined, fallback = 'Customer'): string {
	if (!claims) return fallback;
	const given = [claims.given_name, claims.family_name].filter(Boolean).join(' ');
	return (
		claims.name?.trim() ||
		given.trim() ||
		claims.preferred_username?.trim() ||
		claims.email?.trim() ||
		claims.phone_number?.trim() ||
		fallback
	);
}

/** One or two letters for an avatar. */
export function initials(name: string): string {
	const words = name
		.replace(/@.*/, '')
		.split(/[\s._-]+/)
		.filter(Boolean);
	const letters = words.length > 1 ? [words[0], words.at(-1)] : [words[0] ?? '?'];
	return letters.map((word) => ([...(word ?? '?')][0] ?? '?').toUpperCase()).join('');
}

/**
 * Whether the user may do something: every scope given, one of the roles given, and one of the
 * global roles given.
 * `can(user, {})` is just "signed in".
 */
export function can(
	user: CurrentUser | null | undefined,
	need: { scope?: string | string[]; role?: string | string[]; globalRole?: string | string[] }
): user is CurrentUser {
	if (!user) return false;
	const scopes = [need.scope ?? []].flat();
	const roles = [need.role ?? []].flat();
	const globalRoles = [need.globalRole ?? []].flat();
	return (
		scopes.every((scope) => user.scopes.includes(scope)) &&
		(roles.length === 0 || roles.some((role) => user.roles.includes(role))) &&
		(globalRoles.length === 0 || globalRoles.some((role) => user.globalRoles.includes(role)))
	);
}

/** The sign-in link that comes back to this page (or another path on this site). */
export function loginHref(returnTo: URL | string = '/'): string {
	const path = typeof returnTo === 'string' ? returnTo : returnTo.pathname + returnTo.search;
	return path === '/' ? '/auth/login' : `/auth/login?returnTo=${encodeURIComponent(path)}`;
}

/** Where a sign-out form posts; it must be a POST form, so another site cannot sign you out. */
export const LOGOUT_ACTION = '/auth/logout';

/** "4 min 05 s", "2 h 10 min", "expired": for a countdown. */
export function timeLeft(seconds: number): string {
	if (seconds <= 0) return 'expired';
	const h = Math.floor(seconds / 3600);
	const m = Math.floor((seconds % 3600) / 60);
	const s = Math.floor(seconds % 60);
	if (h) return `${h} h ${String(m).padStart(2, '0')} min`;
	if (m) return `${m} min ${String(s).padStart(2, '0')} s`;
	return `${s} s`;
}
