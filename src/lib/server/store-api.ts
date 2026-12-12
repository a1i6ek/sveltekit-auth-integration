import { error, fail, isActionFailure, type ActionFailure, type RequestEvent } from '@sveltejs/kit';
import { STORE_API_URL } from '$app/env/private';
import { signInAgain } from './auth/guards.ts';
import { SessionExpired, accessToken } from './auth/session.ts';

export type { Order, Product, ShippingAddress, StoreProfile } from '#lib/types.ts';

/** An answer from the store API that was not a success, with its problem detail (RFC 9457). */
export class StoreApiError extends Error {
	constructor(
		readonly status: number,
		message: string,
		readonly wwwAuthenticate: string | null
	) {
		super(message);
	}
}

/**
 * Calls the store API, as the signed-in user when there is a session. A 401 is retried
 * once after a forced refresh: the token may have been revoked or its key rotated.
 */
export async function storeApi<T>(
	event: Pick<RequestEvent, 'locals' | 'cookies' | 'url'>,
	path: string,
	init: { method?: string; body?: unknown; anonymous?: boolean } = {}
): Promise<T> {
	const session = init.anonymous ? null : event.locals.session;

	const send = async (token?: string) =>
		fetch(`${STORE_API_URL}${path}`, {
			method: init.method ?? 'GET',
			headers: {
				accept: 'application/json',
				...(init.body !== undefined && { 'content-type': 'application/json' }),
				...(token && { authorization: `Bearer ${token}` })
			},
			body: init.body !== undefined ? JSON.stringify(init.body) : undefined
		});

	let response: Response;
	try {
		response = await send(session ? await accessToken(session) : undefined);
		if (response.status === 401 && session) {
			response = await send(await accessToken(session, true));
		}
	} catch (e) {
		if (e instanceof SessionExpired) await signInAgain(event, session, e.message);
		if (e instanceof TypeError) error(502, `The store API (${STORE_API_URL}) is not reachable`);
		throw e;
	}

	if (response.status === 401 && session) {
		await signInAgain(event, session, 'the store API refused the token');
	}
	if (!response.ok) {
		const body = (await response.json().catch(() => ({}))) as { detail?: string; title?: string };
		throw new StoreApiError(
			response.status,
			body.detail || body.title || response.statusText,
			response.headers.get('www-authenticate')
		);
	}
	return (response.status === 204 ? undefined : await response.json()) as T;
}

/** A form's answer when the store API refused: its status, and its problem detail as `message`. */
export type StoreFailure = ActionFailure<{ message: string }>;

/**
 * For a form action: a refusal from the store API becomes the form's error message, with the
 * API's status; anything else is thrown on. Test the result with `failed`.
 */
export async function orFail<T>(call: Promise<T>): Promise<T | StoreFailure> {
	try {
		return await call;
	} catch (e) {
		if (e instanceof StoreApiError) return fail(e.status, { message: e.message });
		throw e;
	}
}

/** Whether `orFail` answered with a refusal; keeps the failure's type, unlike `isActionFailure`. */
export function failed<T>(result: T | StoreFailure): result is StoreFailure {
	return isActionFailure(result);
}

/** The store API's answer as a value, never thrown: for pages that show refusals as they are. */
export type StoreApiResult<T> =
	| { ok: true; status: number; data: T }
	| { ok: false; status: number; message: string; wwwAuthenticate: string | null };

/**
 * Like `storeApi`, but a refusal is returned rather than thrown. A session the identity server
 * no longer honours still sends the browser to sign in again.
 */
export async function storeApiResult<T>(
	event: Pick<RequestEvent, 'locals' | 'cookies' | 'url'>,
	path: string,
	init: { method?: string; body?: unknown; anonymous?: boolean } = {}
): Promise<StoreApiResult<T>> {
	try {
		const data = await storeApi<T>(event, path, init);
		return { ok: true, status: 200, data };
	} catch (e) {
		if (e instanceof StoreApiError) {
			return {
				ok: false,
				status: e.status,
				message: e.message,
				wwwAuthenticate: e.wwwAuthenticate
			};
		}
		throw e;
	}
}
