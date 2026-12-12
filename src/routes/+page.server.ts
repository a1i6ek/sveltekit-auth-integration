import { likedIds, productActions } from '#lib/server/actions.ts';
import { storeApi } from '#lib/server/store-api.ts';
import type { Product } from '#lib/types.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const q = event.url.searchParams.get('q') ?? '';
	const category = event.url.searchParams.get('category') ?? '';
	const query = new URLSearchParams({ q, category }).toString();

	const [products, categories, liked] = await Promise.all([
		storeApi<Product[]>(event, `/api/products?${query}`, { anonymous: true }),
		storeApi<string[]>(event, '/api/categories', { anonymous: true }),
		likedIds(event)
	]);
	return {
		products,
		categories,
		liked,
		q,
		category,
		signinError: event.url.searchParams.get('signin_error')
	};
};

export const actions: Actions = productActions;
