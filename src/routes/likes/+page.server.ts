import { productActions } from '#lib/server/actions.ts';
import { requireSession } from '#lib/server/auth/guards.ts';
import { storeApi } from '#lib/server/store-api.ts';
import type { Product } from '#lib/types.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	requireSession(event);
	return { products: await storeApi<Product[]>(event, '/api/likes') };
};

export const actions: Actions = productActions;
