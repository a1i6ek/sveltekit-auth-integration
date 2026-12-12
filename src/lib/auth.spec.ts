import { describe, expect, it } from 'vitest';
import { can, displayName, initials, loginHref, timeLeft, type CurrentUser } from './auth.ts';

const user: CurrentUser = {
	sub: 'ada',
	name: 'Ada Lovelace',
	scopes: ['openid', 'store.read', 'store.write'],
	roles: ['support'],
	globalRoles: ['staff'],
	isAdmin: false
};

describe('displayName', () => {
	it('prefers name, then given and family name, username, email, phone', () => {
		expect(displayName({ name: 'Ada', email: 'a@x' })).toBe('Ada');
		expect(displayName({ given_name: 'Ada', family_name: 'Lovelace' })).toBe('Ada Lovelace');
		expect(displayName({ preferred_username: 'ada', email: 'a@x' })).toBe('ada');
		expect(displayName({ email: 'a@x' })).toBe('a@x');
		expect(displayName({ phone_number: '+1555' })).toBe('+1555');
		expect(displayName({ name: '  ' })).toBe('Customer');
		expect(displayName(null, 'Guest')).toBe('Guest');
	});
});

describe('initials', () => {
	it('takes the first and last word, or an email before the @', () => {
		expect(initials('Ada Lovelace')).toBe('AL');
		expect(initials('ada.byron.lovelace@example.com')).toBe('AL');
		expect(initials('ada')).toBe('A');
		expect(initials('')).toBe('?');
	});
});

describe('can', () => {
	it('needs every scope and any one role', () => {
		expect(can(user, {})).toBe(true);
		expect(can(user, { scope: 'store.write' })).toBe(true);
		expect(can(user, { scope: ['store.read', 'admin'] })).toBe(false);
		expect(can(user, { role: ['store-admin', 'support'] })).toBe(true);
		expect(can(user, { scope: 'store.read', role: 'store-admin' })).toBe(false);
		expect(can(user, { globalRole: 'staff' })).toBe(true);
		expect(can(user, { role: 'staff' })).toBe(false); // a global role is not this app's
		expect(can(user, { role: 'support', globalRole: ['staff', 'auditor'] })).toBe(true);
	});

	it('is false for someone signed out', () => {
		expect(can(null, {})).toBe(false);
		expect(can(undefined, { scope: 'openid' })).toBe(false);
	});
});

describe('loginHref', () => {
	it('comes back to the page, path and query only', () => {
		expect(loginHref(new URL('https://shop.test/orders?page=2'))).toBe(
			'/auth/login?returnTo=%2Forders%3Fpage%3D2'
		);
		expect(loginHref('/')).toBe('/auth/login');
		expect(loginHref()).toBe('/auth/login');
	});
});

describe('timeLeft', () => {
	it('reads as a countdown', () => {
		expect(timeLeft(0)).toBe('expired');
		expect(timeLeft(42)).toBe('42 s');
		expect(timeLeft(245)).toBe('4 min 05 s');
		expect(timeLeft(7800)).toBe('2 h 10 min');
	});
});
