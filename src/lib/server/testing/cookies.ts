import type { Cookies } from '@sveltejs/kit';

type Options = Parameters<Cookies['set']>[2];

/** A cookie jar standing in for SvelteKit's, remembering the options each cookie was set with. */
export function fakeCookies() {
	const jar = new Map<string, { value: string; options: Options }>();
	const cookies = {
		get: (name: string) => jar.get(name)?.value,
		getAll: () => [...jar].map(([name, { value }]) => ({ name, value })),
		set: (name: string, value: string, options: Options) => void jar.set(name, { value, options }),
		delete: (name: string) => void jar.delete(name),
		serialize: () => ''
	} as unknown as Cookies;
	return { cookies, jar };
}
