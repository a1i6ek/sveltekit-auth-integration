import { error, redirect, type RequestEvent } from '@sveltejs/kit';
import { ADMIN_ROLE } from '$app/env/private';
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
	if (!session) return false;
	const roles = accessClaims(session).roles ?? session.user.roles ?? [];
	return roles.includes(ADMIN_ROLE);
}
