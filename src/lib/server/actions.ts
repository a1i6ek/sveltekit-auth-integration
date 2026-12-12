import { type RequestEvent } from '@sveltejs/kit';
import { readCart, writeCart } from './cart.ts';
import { requireSession } from '#lib/server/auth/guards.ts';
import { failed, orFail, storeApi } from '#lib/server/store-api.ts';
import { text } from './form.ts';

/** The actions every product listing shares: like, unlike, add to the cart. */
export const productActions = {
	like: async (event: RequestEvent) => {
		requireSession(event);
		const data = await event.request.formData();
		const id = text(data, 'productId');
		const liked = data.get('liked') === 'true';
		const result = await orFail(
			storeApi(event, `/api/likes/${encodeURIComponent(id)}`, { method: liked ? 'DELETE' : 'PUT' })
		);
		if (failed(result)) return result;
	},
	addToCart: async ({ request, cookies }: RequestEvent) => {
		const id = text(await request.formData(), 'productId');
		const cart = readCart(cookies);
		cart[id] = Math.min((cart[id] ?? 0) + 1, 99);
		writeCart(cookies, cart);
		return { added: id };
	}
};

/** The ids the signed-in person likes; none when signed out. */
export async function likedIds(event: Pick<RequestEvent, 'locals' | 'cookies' | 'url'>) {
	if (!event.locals.session) return [];
	const liked = await storeApi<{ id: string }[]>(event, '/api/likes');
	return liked.map((p) => p.id);
}
