import type { Cookies } from '@sveltejs/kit';
import { dev } from '$app/env';

/** The cart is the browser's: product id to quantity, in a cookie, signed in or not. */
export type Cart = Record<string, number>;

const CART_COOKIE = 'store_cart';
const options = {
	path: '/',
	httpOnly: true,
	sameSite: 'lax' as const,
	secure: !dev,
	maxAge: 30 * 86400
};

export function readCart(cookies: Cookies): Cart {
	try {
		const parsed: unknown = JSON.parse(cookies.get(CART_COOKIE) ?? '{}');
		if (!parsed || typeof parsed !== 'object') return {};
		const cart: Cart = {};
		for (const [id, qty] of Object.entries(parsed as Record<string, unknown>)) {
			if (/^[\w-]{1,40}$/.test(id) && typeof qty === 'number' && Number.isInteger(qty) && qty > 0)
				cart[id] = Math.min(qty, 99);
		}
		return cart;
	} catch {
		return {};
	}
}

export function writeCart(cookies: Cookies, cart: Cart) {
	if (Object.keys(cart).length === 0) cookies.delete(CART_COOKIE, options);
	else cookies.set(CART_COOKIE, JSON.stringify(cart), options);
}

export function cartCount(cart: Cart) {
	return Object.values(cart).reduce((sum, qty) => sum + qty, 0);
}
