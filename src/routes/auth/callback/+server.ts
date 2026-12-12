import { error, redirect } from '@sveltejs/kit';
import { takeLogin } from '#lib/server/auth/authorize.ts';
import { exchangeCode, OAuthError } from '#lib/server/auth/client.ts';
import { createSession, destroySession } from '#lib/server/auth/session.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url, cookies, locals }) => {
	// Only the sign-in this browser began: its state is in a cookie, and taken once.
	const transaction = takeLogin(cookies, url.searchParams.get('state'));
	if (!transaction) {
		error(400, 'This sign-in was not started here, or took too long. Please sign in again.');
	}

	try {
		const { tokens, claims } = await exchangeCode(url, transaction);
		destroySession(cookies, locals.session); // a new sign-in replaces any older one
		createSession(cookies, tokens, claims, transaction.method);
	} catch (e) {
		// The server's refusal (access_denied, invalid_grant…) is shown on the shop page.
		if (e instanceof OAuthError) redirect(303, `/?signin_error=${encodeURIComponent(e.message)}`);
		// A wrong iss, state or ID token: openid-client refused the answer itself.
		console.warn('[callback] refused:', e instanceof Error ? e.message : e);
		error(400, 'The sign-in answer did not pass its checks. Please sign in again.');
	}

	redirect(303, transaction.returnTo);
};
