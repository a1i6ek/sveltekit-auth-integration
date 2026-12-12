/**
 * Headers every answer carries. The Content-Security-Policy is SvelteKit's (vite.config.ts),
 * which adds hashes for its own inline scripts.
 */
export function securityHeaders(headers: Headers, signedIn: boolean) {
	headers.set('x-content-type-options', 'nosniff');
	headers.set('referrer-policy', 'same-origin');
	headers.set('x-frame-options', 'DENY');
	headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=()');
	// A signed-in page is that person's: never kept by a shared cache or the back button's.
	if (signedIn) headers.set('cache-control', 'private, no-store');
}
