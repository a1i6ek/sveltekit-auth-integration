import { fail, redirect } from '@sveltejs/kit';
import { readCart, writeCart } from '#lib/server/cart.ts';
import { requireSession } from '#lib/server/auth/guards.ts';
import { failed, orFail, storeApi } from '#lib/server/store-api.ts';
import type { Order, Product, StoreProfile } from '#lib/types.ts';
import type { Actions, PageServerLoad } from './$types';
import { text } from '#lib/server/form.ts';

export const load: PageServerLoad = async (event) => {
	const cart = readCart(event.cookies);
	const products = await Promise.all(
		Object.keys(cart).map((id) =>
			storeApi<Product>(event, `/api/products/${encodeURIComponent(id)}`, {
				anonymous: true
			}).catch(() => null)
		)
	);
	const lines = products
		.filter((p): p is Product => p !== null)
		.map((product) => ({ product, quantity: cart[product.id] }));

	const profile = event.locals.session ? await storeApi<StoreProfile>(event, '/api/profile') : null;

	return {
		lines,
		total: lines.reduce((sum, l) => sum + l.product.price * l.quantity, 0),
		shippingAddress: profile?.shippingAddress ?? null
	};
};

export const actions: Actions = {
	update: async ({ request, cookies }) => {
		const data = await request.formData();
		const id = text(data, 'productId');
		const quantity = Number(data.get('quantity'));
		const cart = readCart(cookies);
		if (Number.isInteger(quantity) && quantity > 0) cart[id] = Math.min(quantity, 99);
		else delete cart[id];
		writeCart(cookies, cart);
	},
	checkout: async (event) => {
		requireSession(event);
		const cart = readCart(event.cookies);
		const items = Object.entries(cart).map(([productId, quantity]) => ({ productId, quantity }));
		if (items.length === 0) return fail(400, { message: 'Your cart is empty.' });

		const order = await orFail(
			storeApi<Order>(event, '/api/orders', { method: 'POST', body: { items } })
		);
		if (failed(order)) return order;
		writeCart(event.cookies, {});
		redirect(303, `/orders/${order.id}?placed=1`);
	}
};
