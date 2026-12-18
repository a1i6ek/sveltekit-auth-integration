/**
 * Headers every answer carries. The Content-Security-Policy is SvelteKit's (vite.config.ts),
 * which adds hashes for its own inline scripts.
 */
export function securityHeaders(headers: Headers, signedIn: boolean, https: boolean) {
	headers.set('x-content-type-options', 'nosniff');
	headers.set('referrer-policy', 'same-origin');
	headers.set('x-frame-options', 'DENY');
	headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=()');
	// The session cookie is __Host- and Secure: keep the browser on https for this host too.
	if (https) headers.set('strict-transport-security', 'max-age=63072000; includeSubDomains');
	// A signed-in page is that person's: never kept by a shared cache or the back button's.
	if (signedIn) headers.set('cache-control', 'private, no-store');
}
