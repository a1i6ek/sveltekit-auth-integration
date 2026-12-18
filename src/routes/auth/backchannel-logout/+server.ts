import { destroySessionsFor } from '#lib/server/auth/session.ts';
import { verifyLogoutToken } from '#lib/server/auth/tokens.ts';
import type { RequestHandler } from './$types';

const headers = { 'cache-control': 'no-store' };

/**
 * OpenID Connect Back-Channel Logout: the identity server posts a logout token here, server to
 * server, when a session ends there. 400 for a token we refuse (not retried), 200 otherwise.
 *
 * SvelteKit's CSRF check refuses form posts without a matching Origin, which a server-to-server
 * post never has: server.js gives this path alone the app's own origin when none is sent. The
 * token is the only credential here; no cookie is read.
 */
export const POST: RequestHandler = async ({ request }) => {
	const form = await request.formData().catch(() => null);
	const token = form?.get('logout_token');
	if (typeof token !== 'string' || !token) {
		return Response.json({ error: 'invalid_request' }, { status: 400, headers });
	}

	try {
		const target = await verifyLogoutToken(token);
		const ended = await destroySessionsFor(target);
		console.info(
			`[backchannel-logout] sid=${target.sid ?? '-'} sub=${target.sub ?? '-'} ended=${ended}${target.replay ? ' (repeat)' : ''}`
		);
		return new Response(null, { status: 200, headers });
	} catch (e) {
		console.warn('[backchannel-logout] refused:', e instanceof Error ? e.message : e);
		return Response.json({ error: 'invalid_request' }, { status: 400, headers });
	}
};
