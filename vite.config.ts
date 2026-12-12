import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		// What $app/env/private requires; the tests never reach a real identity server.
		env: { CLIENT_ID: 'test-client', CLIENT_SECRET: 'test-secret', ISSUER: 'https://id.test' }
	},
	// 5173-5175 are the identity server's apps.
	server: { port: 5180, strictPort: true, host: 'localhost' },
	preview: { port: 5180, strictPort: true },
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			// A Node server (build/), run by server.js: see README.md, Deploy.
			adapter: adapter(),

			// SvelteKit adds hashes for its own inline scripts, so nothing else may run. No
			// form-action: sign-in and sign-out end in a redirect to the identity server.
			csp: {
				mode: 'auto',
				directives: {
					'default-src': ['self'],
					'script-src': ['self'],
					'style-src': ['self', 'unsafe-inline'],
					'img-src': ['self', 'data:'],
					'object-src': ['none'],
					'base-uri': ['self'],
					'frame-ancestors': ['none']
				}
			}
		})
	]
});
