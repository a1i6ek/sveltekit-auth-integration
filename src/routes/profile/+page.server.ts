import { fail } from '@sveltejs/kit';
import { ISSUER } from '$app/env/private';
import { OAuthError, userinfo } from '#lib/server/auth/client.ts';
import { requireSession } from '#lib/server/auth/guards.ts';
import { accessToken, sessionCount, SessionExpired } from '#lib/server/auth/session.ts';
import { decodeHeader, decodeJwt } from '#lib/server/auth/tokens.ts';
import { failed, orFail, storeApi } from '#lib/server/store-api.ts';
import type { ShippingAddress, StoreProfile } from '#lib/types.ts';
import type { Actions, PageServerLoad } from './$types';
import { text } from '#lib/server/form.ts';

export const load: PageServerLoad = async (event) => {
	const session = requireSession(event);

	const [profile, info, apiView] = await Promise.all([
		storeApi<StoreProfile>(event, '/api/profile'),
		accessToken(session)
			.then((token) => userinfo(token, session.user.sub!))
			.catch((e: unknown) => ({ error: e instanceof Error ? e.message : String(e) })),
		storeApi<{ headers: Record<string, unknown>; claims: Record<string, unknown> }>(
			event,
			'/api/me/token'
		).catch((e: unknown) => ({ error: e instanceof Error ? e.message : String(e) }))
	]);

	return {
		identity: session.user,
		userinfo: info,
		profile,
		accountUrl: `${ISSUER}/`,
		tokens: {
			scope: session.scope,
			accessHeader: decodeHeader(session.accessToken),
			accessClaims: decodeJwt(session.accessToken),
			accessExpiresAt: session.accessExpiresAt,
			hasRefreshToken: !!session.refreshToken,
			idClaims: session.idToken ? decodeJwt(session.idToken) : null,
			createdAt: session.createdAt,
			signInMethod: session.signInMethod,
			refreshedAt: session.refreshedAt ?? null,
			refreshCount: session.refreshCount,
			liveSessions: sessionCount()
		},
		apiView
	};
};

const field = text;

export const actions: Actions = {
	save: async (event) => {
		requireSession(event);
		const data = await event.request.formData();
		const shippingAddress: ShippingAddress = {
			fullName: field(data, 'fullName'),
			line1: field(data, 'line1'),
			city: field(data, 'city'),
			postalCode: field(data, 'postalCode'),
			country: field(data, 'country'),
			phone: field(data, 'phone')
		};
		const result = await orFail(
			storeApi(event, '/api/profile', {
				method: 'PUT',
				body: { shippingAddress, newsletter: data.get('newsletter') === 'on' }
			})
		);
		return failed(result) ? result : { saved: true };
	},
	refresh: async (event) => {
		const session = requireSession(event);
		try {
			await accessToken(session, true);
		} catch (e) {
			if (e instanceof SessionExpired || e instanceof OAuthError) {
				return fail(401, { message: `Refresh failed: ${e.message}` });
			}
			throw e;
		}
		return { refreshed: true };
	}
};
