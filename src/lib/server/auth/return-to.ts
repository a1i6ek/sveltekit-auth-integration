/** Only a path on this site may be returned to after sign-in: never an address someone else chose. */
export function safeReturnTo(value: string | null | undefined): string {
	if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
		return '/';
	}
	// Browsers drop tabs and newlines inside URLs: `/\t/evil.example` would become `//evil.example`.
	// eslint-disable-next-line no-control-regex
	if (/[\u0000-\u001f\u007f]/.test(value)) return '/';
	return value;
}

/** Where to begin a sign-in that comes back to `returnTo`. */
export function loginPath(returnTo: string, reason?: string): string {
	const query = new URLSearchParams({ returnTo: safeReturnTo(returnTo) });
	if (reason) query.set('reason', reason);
	return `/auth/login?${query}`;
}
