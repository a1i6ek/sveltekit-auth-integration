import { dev } from '$app/env';

/** The browser's only credential: a random key to a server-side session. */
export const SESSION_COOKIE = 'store_session';
/** The `state` of the sign-in this browser began, so a callback it did not begin is refused. */
export const LOGIN_COOKIE = 'store_login';

/** Never readable by scripts, not sent on cross-site posts, https-only outside development. */
export const cookieOptions = {
	path: '/',
	httpOnly: true,
	sameSite: 'lax' as const,
	secure: !dev
};
