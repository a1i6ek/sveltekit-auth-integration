import { error, redirect } from '@sveltejs/kit';
import { ISSUER } from '$app/env/private';
import { takeLogin } from '#lib/server/auth/authorize.ts';
import { exchangeCode, OAuthError } from '#lib/server/auth/client.ts';
import { getDiscovery } from '#lib/server/auth/discovery.ts';
import { createSession, destroySession } from '#lib/server/auth/session.ts';
import { verifyIdToken } from '#lib/server/auth/tokens.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url, cookies, locals }) => {
	const params = url.searchParams;
	const transaction = takeLogin(cookies, params.get('state'));
	if (!transaction) {
		error(400, 'This sign-in was not started here, or took too long. Please sign in again.');
	}

	// RFC 9207: the answer names who sent it, so a mix-up with another server is caught.
	const config = await getDiscovery();
	const iss = params.get('iss');
	if (config.authorization_response_iss_parameter_supported && iss !== ISSUER) {
		error(400, `The sign-in answer came from ${iss ?? 'an unnamed issuer'}, not ${ISSUER}.`);
	}

	const failure = params.get('error');
	if (failure) {
		const description = params.get('error_description') ?? '';
		redirect(303, `/?signin_error=${encodeURIComponent(`${failure}: ${description}`)}`);
	}

	const code = params.get('code');
	if (!code) error(400, 'The sign-in answer has no code.');

	try {
		const tokens = await exchangeCode(code, transaction.verifier);
		if (!tokens.id_token)
			error(502, 'The identity server issued no ID token (was openid granted?).');
		const user = await verifyIdToken(tokens.id_token, transaction.nonce);

		destroySession(cookies, locals.session); // a new sign-in replaces any older one
		createSession(cookies, tokens, user, transaction.method);
	} catch (e) {
		if (e instanceof OAuthError) {
			redirect(303, `/?signin_error=${encodeURIComponent(e.message)}`);
		}
		throw e;
	}

	redirect(303, transaction.returnTo);
};
