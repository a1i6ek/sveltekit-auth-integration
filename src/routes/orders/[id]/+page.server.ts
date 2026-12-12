import { error } from '@sveltejs/kit';
import { requireSession } from '#lib/server/auth/guards.ts';
import { failed, orFail, storeApi, StoreApiError } from '#lib/server/store-api.ts';
import type { Order } from '#lib/types.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	requireSession(event);
	try {
		return {
			order: await storeApi<Order>(event, `/api/orders/${encodeURIComponent(event.params.id)}`),
			placed: event.url.searchParams.has('placed')
		};
	} catch (e) {
		if (e instanceof StoreApiError && e.status === 404) error(404, 'No such order');
		throw e;
	}
};

export const actions: Actions = {
	cancel: async (event) => {
		requireSession(event);
		const result = await orFail(
			storeApi(event, `/api/orders/${encodeURIComponent(event.params.id)}/cancel`, {
				method: 'POST'
			})
		);
		if (failed(result)) return result;
	}
};
