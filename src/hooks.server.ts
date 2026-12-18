import type { Handle } from '@sveltejs/kit/hooks';
import { readSession } from '#lib/server/auth/session.ts';
import { securityHeaders } from '#lib/server/security/headers.ts';

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.session = await readSession(event.cookies);

	const response = await resolve(event);
	securityHeaders(response.headers, event.locals.session !== null, event.url.protocol === 'https:');
	return response;
};
