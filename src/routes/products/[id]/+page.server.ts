import { error } from '@sveltejs/kit';
import { likedIds, productActions } from '#lib/server/actions.ts';
import { storeApi, StoreApiError } from '#lib/server/store-api.ts';
import type { Product } from '#lib/types.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	try {
		const [product, liked] = await Promise.all([
			storeApi<Product>(event, `/api/products/${encodeURIComponent(event.params.id)}`, {
				anonymous: true
			}),
			likedIds(event)
		]);
		return { product, liked: liked.includes(product.id) };
	} catch (e) {
		if (e instanceof StoreApiError && e.status === 404) error(404, 'No such product');
		throw e;
	}
};

export const actions: Actions = productActions;
