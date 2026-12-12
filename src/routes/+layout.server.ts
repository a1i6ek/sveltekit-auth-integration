import { cartCount, readCart } from '#lib/server/cart.ts';
import { isAdmin } from '#lib/server/auth/guards.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals, cookies }) => {
	const session = locals.session;
	return {
		user: session && {
			sub: session.user.sub,
			name:
				session.user.name ||
				session.user.preferred_username ||
				session.user.email ||
				session.user.phone_number ||
				'Customer',
			isAdmin: isAdmin(session)
		},
		cartCount: cartCount(readCart(cookies))
	};
};
