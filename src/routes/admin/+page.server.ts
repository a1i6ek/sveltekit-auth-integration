import { requireAdmin } from '#lib/server/auth/guards.ts';
import { failed, orFail, storeApi } from '#lib/server/store-api.ts';
import type { Product } from '#lib/types.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';
import { text } from '#lib/server/form.ts';

export const load: PageServerLoad = async (event) => {
	requireAdmin(event);
	return { products: await storeApi<Product[]>(event, '/api/products', { anonymous: true }) };
};

const input = (data: FormData) => ({
	name: text(data, 'name'),
	description: text(data, 'description'),
	category: text(data, 'category'),
	emoji: text(data, 'emoji'),
	price: data.get('price') ? Number(data.get('price')) : null,
	stock: data.get('stock') ? Number(data.get('stock')) : null
});

async function call(event: RequestEvent, path: string, method: string, body?: unknown) {
	requireAdmin(event);
	const result = await orFail(storeApi(event, path, { method, body }));
	if (failed(result)) return result;
}

export const actions: Actions = {
	create: async (event) =>
		call(event, '/api/products', 'POST', input(await event.request.formData())),
	update: async (event) => {
		const data = await event.request.formData();
		return call(event, `/api/products/${encodeURIComponent(text(data, 'id'))}`, 'PUT', input(data));
	},
	delete: async (event) => {
		const data = await event.request.formData();
		return call(event, `/api/products/${encodeURIComponent(text(data, 'id'))}`, 'DELETE');
	}
};
