import { error, redirect, type RequestEvent } from '@sveltejs/kit';
import { ADMIN_ROLE } from '$app/env/private';
import { hasGlobalRole, hasRole, hasScope } from './access.ts';
import { loginPath } from './return-to.ts';
import { destroySession, type Session } from './session.ts';
import { decodeJwt } from './tokens.ts';

type Event = Pick<RequestEvent, 'locals' | 'cookies' | 'url'>;

const here = (event: Pick<RequestEvent, 'url'>) => event.url.pathname + event.url.search;

/** The signed-in session, or a redirect to sign in first and come back here. */
export function requireSession(event: Pick<RequestEvent, 'locals' | 'url'>): Session {
	const session = event.locals.session;
	if (!session) redirect(303, loginPath(here(event)));
	return session;
}

/**
 * A session holding the admin role. Only spares a page that would fail: the store API checks
 * the role in the token itself.
 */
export function requireAdmin(event: Pick<RequestEvent, 'locals' | 'url'>): Session {
	const session = requireSession(event);
	if (!isAdmin(session)) error(403, `Managing the catalogue needs the ${ADMIN_ROLE} role.`);
	return session;
}

/** The session if its token has every scope: sign in first without a session, 403 without the scope. */
export function requireScope(
	event: Pick<RequestEvent, 'locals' | 'url'>,
	...scopes: string[]
): Session {
	const session = requireSession(event);
	if (!hasScope(session, ...scopes)) error(403, `This needs the ${scopes.join(' and ')} scope.`);
	return session;
}

/** The session if it holds one of the roles: sign in first without a session, 403 without the role. */
export function requireRole(
	event: Pick<RequestEvent, 'locals' | 'url'>,
	...roles: string[]
): Session {
	const session = requireSession(event);
	if (!hasRole(session, ...roles)) error(403, `This needs the ${roles.join(' or ')} role.`);
	return session;
}

/** The session if it holds one of the global roles: sign in first without a session, 403 without. */
export function requireGlobalRole(
	event: Pick<RequestEvent, 'locals' | 'url'>,
	...roles: string[]
): Session {
	const session = requireSession(event);
	if (!hasGlobalRole(session, ...roles))
		error(403, `This needs the global ${roles.join(' or ')} role.`);
	return session;
}

/** Ends the session and sends the browser to sign in again, saying why. */
export async function signInAgain(
	event: Event,
	session: Session | null,
	reason: string
): Promise<never> {
	await destroySession(event.cookies, session);
	redirect(303, loginPath(here(event), reason));
}

/** The access token's claims: this app received it straight from the token endpoint. */
export function accessClaims(session: Session) {
	return decodeJwt(session.accessToken) as Record<string, unknown> & {
		scope?: string;
		roles?: string[];
	};
}

export function isAdmin(session: Session | null) {
	return hasRole(session, ADMIN_ROLE);
}
