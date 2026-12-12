import * as client from 'openid-client';
import { APP_URL, STORE_API_RESOURCE } from '$app/env/private';
import { getConfig } from './discovery.ts';
import type { IdClaims } from './tokens.ts';

/** The token endpoint's answer (RFC 6749 §5.1). */
export type TokenSet = {
	access_token: string;
	expires_in: number;
	scope?: string;
	id_token?: string;
	refresh_token?: string;
};

/** An error the identity server answered with (RFC 6749 §5.2), however it arrived. */
export class OAuthError extends Error {
	constructor(
		readonly status: number,
		readonly error: string,
		readonly description = ''
	) {
		super(description ? `${error}: ${description}` : error);
	}
}

export const callbackUrl = `${APP_URL}/auth/callback`;

/** openid-client's errors as one shape; anything else (a network failure) is thrown on. */
async function oauth<T>(call: Promise<T>): Promise<T> {
	try {
		return await call;
	} catch (e) {
		if (e instanceof client.ResponseBodyError) {
			throw new OAuthError(e.status, e.error, e.error_description ?? '');
		}
		if (e instanceof client.AuthorizationResponseError) {
			throw new OAuthError(400, e.error, e.error_description ?? '');
		}
		throw e;
	}
}

function tokenSet(response: client.TokenEndpointResponse): TokenSet {
	return {
		access_token: response.access_token,
		expires_in: response.expires_in ?? 300,
		scope: response.scope,
		id_token: response.id_token,
		refresh_token: response.refresh_token
	};
}

/**
 * The callback: openid-client checks the state, the RFC 9207 `iss`, any error the server sent,
 * then exchanges the code with the PKCE verifier and checks the ID token (signature, iss, aud,
 * exp, nonce, azp).
 */
export async function exchangeCode(
	callback: URL,
	checks: { state: string; nonce: string; verifier: string }
): Promise<{ tokens: TokenSet; claims: IdClaims }> {
	const config = await getConfig();
	// The registered redirect URI, whatever address the request reached us on.
	const current = new URL(callbackUrl);
	current.search = callback.search;

	const response = await oauth(
		client.authorizationCodeGrant(
			config,
			current,
			{
				pkceCodeVerifier: checks.verifier,
				expectedState: checks.state,
				expectedNonce: checks.nonce,
				idTokenExpected: true
			},
			{ resource: STORE_API_RESOURCE }
		)
	);
	return { tokens: tokenSet(response), claims: response.claims() as IdClaims };
}

/** A refresh; the new ID token, if any, is checked by openid-client, and its claims returned. */
export async function refreshTokens(refreshToken: string) {
	const response = await oauth(client.refreshTokenGrant(await getConfig(), refreshToken));
	return { tokens: tokenSet(response), claims: response.claims() as IdClaims | undefined };
}

export async function revoke(token: string, hint: 'refresh_token' | 'access_token') {
	await oauth(client.tokenRevocation(await getConfig(), token, { token_type_hint: hint }));
}

/** Userinfo, refused unless it is about `subject` (OpenID Connect Core §5.3.2). */
export async function userinfo(accessToken: string, subject: string) {
	return oauth(client.fetchUserInfo(await getConfig(), accessToken, subject));
}

/** RP-initiated logout: where to send the browser to end the identity server's session too. */
export async function endSessionUrl(idToken: string | undefined) {
	const config = await getConfig();
	return client
		.buildEndSessionUrl(config, {
			...(idToken && { id_token_hint: idToken }),
			post_logout_redirect_uri: `${APP_URL}/`
		})
		.toString();
}
