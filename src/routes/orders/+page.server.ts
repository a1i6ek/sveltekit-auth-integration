import { requireSession } from '#lib/server/auth/guards.ts';
import { storeApi } from '#lib/server/store-api.ts';
import type { Order } from '#lib/types.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	requireSession(event);
	return { orders: await storeApi<Order[]>(event, '/api/orders') };
};
