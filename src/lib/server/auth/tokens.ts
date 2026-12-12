import * as jose from 'jose';
import { CLIENT_ID, ISSUER } from '$app/env/private';
import { appStorage } from '../storage/app-storage.ts';
import { SIGNING_ALGORITHMS, signingKeys } from './discovery.ts';
import { checkLogoutToken } from './logout-token.ts';

/** The ID token's claims this app reads; openid-client has checked them. */
export type IdClaims = jose.JWTPayload & {
	/** Always present: openid-client refuses an ID token without it. */
	sub: string;
	sid?: string;
	name?: string;
	given_name?: string;
	family_name?: string;
	preferred_username?: string;
	email?: string;
	email_verified?: boolean;
	phone_number?: string;
	phone_number_verified?: boolean;
	roles?: string[];
	global_roles?: string[];
	auth_time?: number;
	amr?: string[];
};

const LOGOUT_TOKEN_MEMORY = 15 * 60_000;

/**
 * A back-channel logout token, which openid-client leaves to the application (jose, by the same
 * author). A token seen before is still honoured, as ending a session twice is harmless; it is
 * reported, as a replay inside its lifetime is worth knowing about.
 */
export async function verifyLogoutToken(token: string) {
	const target = await checkLogoutToken(token, await signingKeys(), {
		issuer: ISSUER,
		audience: CLIENT_ID,
		algorithms: SIGNING_ALGORITHMS
	});
	const fresh = await appStorage().raw.add(`logout-jti:${target.jti}`, '1', LOGOUT_TOKEN_MEMORY);
	return { ...target, replay: !fresh };
}

/** Reads a token's claims without checking it: only for a token this app got straight from the
    token endpoint, to show or to read its roles. */
export const decodeJwt = (token: string) => jose.decodeJwt(token);
export const decodeHeader = (token: string) => jose.decodeProtectedHeader(token);
