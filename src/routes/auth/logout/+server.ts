import { redirect } from '@sveltejs/kit';
import { ISSUER } from '$app/env/private';
import { endSessionUrl, revoke } from '#lib/server/auth/client.ts';
import { destroySession } from '#lib/server/auth/session.ts';
import type { RequestHandler } from './$types';

/** Ends this app's session, revokes the refresh token, then signs out at the identity server. */
export const POST: RequestHandler = async ({ locals, cookies }) => {
	const session = locals.session;
	await destroySession(cookies, session);
	if (!session) redirect(303, '/');

	if (session.refreshToken) {
		await revoke(session.refreshToken, 'refresh_token').catch((e: unknown) => {
			console.warn('[logout] revoking the refresh token failed:', e);
		});
	}
	redirect(303, await endSessionUrl(session.idToken), { external: [new URL(ISSUER).origin] });
};
