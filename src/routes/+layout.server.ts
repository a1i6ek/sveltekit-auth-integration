import { displayName, type CurrentUser } from '#lib/auth.ts';
import { globalRolesOf, rolesOf, scopesOf } from '#lib/server/auth/access.ts';
import { isAdmin } from '#lib/server/auth/guards.ts';
import { cartCount, readCart } from '#lib/server/cart.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals, cookies }) => {
	const session = locals.session;
	const user: CurrentUser | null = session && {
		sub: session.user.sub,
		name: displayName(session.user),
		email: session.user.email,
		scopes: scopesOf(session),
		roles: rolesOf(session),
		globalRoles: globalRolesOf(session),
		isAdmin: isAdmin(session)
	};
	return { user, cartCount: cartCount(readCart(cookies)) };
};
