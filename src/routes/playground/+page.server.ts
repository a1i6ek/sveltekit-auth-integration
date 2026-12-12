import { tokenStatus } from '#lib/server/auth/access.ts';
import { requireSession } from '#lib/server/auth/guards.ts';
import { storeApiResult } from '#lib/server/store-api.ts';
import type { PageServerLoad } from './$types';

/** The store API's example routes (AuthExamplesController), each showing one way to check a caller. */
const EXAMPLES = [
	{
		path: '/api/examples/public',
		what: 'Open to everyone; names the caller when a token comes along',
		anonymous: true
	},
	{ path: '/api/examples/public', what: 'The same route, with your token' },
	{ path: '/api/examples/me', what: 'Any valid token: who you are, as the token says' },
	{ path: '/api/examples/read', what: 'An annotation: @Authorize.Read needs store.read' },
	{ path: '/api/examples/write', what: 'In code: AuthUtils.requireScopes("store.write")' },
	{ path: '/api/examples/admin', what: 'A role from the token: the admin role, else 403' },
	{
		path: '/api/examples/check?scope=store.write&role=store-admin',
		what: 'Asks instead of refusing'
	},
	{
		path: '/api/examples/userinfo',
		what: 'The API fetches your profile from the identity server with your token'
	},
	{
		path: '/api/examples/introspect',
		what: 'The API asks the identity server whether your token is still live (501 until set up)'
	},
	{
		path: '/api/examples/discovery',
		what: "The identity server's discovery document",
		anonymous: true
	},
	{ path: '/api/examples/keys', what: 'The keys tokens are checked against', anonymous: true }
] as const;

export const load: PageServerLoad = async (event) => {
	const session = requireSession(event);
	const results = await Promise.all(
		EXAMPLES.map(async (example) => ({
			...example,
			anonymous: 'anonymous' in example,
			result: await storeApiResult<unknown>(event, example.path, {
				anonymous: 'anonymous' in example
			})
		}))
	);
	return { results, token: tokenStatus(session) };
};
