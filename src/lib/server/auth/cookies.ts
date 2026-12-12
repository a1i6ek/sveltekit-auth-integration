import { dev } from '$app/env';

/**
 * Over https the names carry `__Host-`: the browser then accepts them only from this exact host,
 * Secure, with Path=/ and no Domain, so a sibling subdomain cannot plant or overwrite them.
 */
const prefix = dev ? '' : '__Host-';

/** The browser's only credential: a random key to a server-side session. */
export const SESSION_COOKIE = `${prefix}store_session`;
/** The `state` of the sign-in this browser began, so a callback it did not begin is refused. */
export const LOGIN_COOKIE = `${prefix}store_login`;

/** Never readable by scripts, not sent on cross-site posts, https-only outside development. */
export const cookieOptions = {
	path: '/',
	httpOnly: true,
	sameSite: 'lax' as const,
	secure: !dev
};
