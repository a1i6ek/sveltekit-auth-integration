import { error, redirect } from '@sveltejs/kit';
import { ISSUER } from '$app/env/private';
import { authorizationUrl, saveLogin } from '#lib/server/auth/authorize.ts';
import { OAuthError } from '#lib/server/auth/client.ts';
import { safeReturnTo } from '#lib/server/auth/return-to.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url, cookies }) => {
	const prompt = url.searchParams.get('prompt') ?? undefined; // e.g. login, to sign in afresh
	const { url: target, transaction } = await authorizationUrl(
		safeReturnTo(url.searchParams.get('returnTo')),
		prompt === 'login' || prompt === 'consent' ? prompt : undefined
	).catch((e: unknown) => {
		// Most often the client is not registered as .env.local says: show what the server said.
		if (e instanceof OAuthError)
			error(502, `The identity server refused to start a sign-in: ${e.message}`);
		throw e;
	});
	await saveLogin(cookies, transaction);
	redirect(303, target, { external: [new URL(ISSUER).origin] });
};
