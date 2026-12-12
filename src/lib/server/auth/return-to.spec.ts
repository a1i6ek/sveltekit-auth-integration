import { describe, expect, it } from 'vitest';
import { loginPath, safeReturnTo } from './return-to.ts';

describe('safeReturnTo', () => {
	it.each([
		['a path on this site', '/orders/o-1?placed=1', '/orders/o-1?placed=1'],
		['the home page', '/', '/'],
		['nothing', null, '/'],
		['an empty value', '', '/'],
		['another site', 'https://evil.example/', '/'],
		['a scheme-relative address', '//evil.example', '/'],
		['a backslash browsers read as a slash', '/\\evil.example', '/'],
		['a tab browsers drop, leaving //', '/\t/evil.example', '/'],
		['a newline browsers drop, leaving //', '/\n/evil.example', '/'],
		['a relative path', 'orders', '/'],
		['a script address', 'javascript:alert(1)', '/']
	])('%s', (_, value, want) => {
		expect(safeReturnTo(value)).toBe(want);
	});
});

describe('loginPath', () => {
	it('carries where to come back to, and why', () => {
		expect(loginPath('/cart', 'expired')).toBe('/auth/login?returnTo=%2Fcart&reason=expired');
	});

	it('never carries another site', () => {
		expect(loginPath('//evil.example')).toBe('/auth/login?returnTo=%2F');
	});
});
