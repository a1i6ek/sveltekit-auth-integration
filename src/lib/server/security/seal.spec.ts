import { describe, expect, it } from 'vitest';
import { Sealer } from './seal.ts';

const secret = 'a-test-secret-that-is-long-enough-123';

describe('Sealer', () => {
	const sealer = new Sealer(secret);

	it('opens what it sealed, under the same key', () => {
		const sealed = sealer.seal('{"refreshToken":"r-1"}', 'session:abc');
		expect(sealed).not.toContain('r-1');
		expect(sealer.open(sealed, 'session:abc')).toBe('{"refreshToken":"r-1"}');
	});

	it('seals the same value differently each time', () => {
		expect(sealer.seal('v', 'k')).not.toBe(sealer.seal('v', 'k'));
	});

	it.each([
		['moved to another storage key', (s: string) => s, 'session:other'],
		[
			'with its body changed',
			(s: string) => s.slice(0, -2) + (s.endsWith('A') ? 'BB' : 'AA'),
			'session:abc'
		],
		[
			'with its tag changed',
			(s: string) => s.replace(/\.([^.]+)\./, '.AAAAAAAAAAAAAAAAAAAAAA.'),
			'session:abc'
		],
		['of another version', (s: string) => s.replace(/^v1/, 'v2'), 'session:abc'],
		['not sealed at all', () => 'plain', 'session:abc']
	])('refuses a value %s', (_, change, key) => {
		expect(sealer.open(change(sealer.seal('secret', 'session:abc')), key)).toBeNull();
	});

	it('refuses a value sealed under another secret', () => {
		const other = new Sealer('another-secret-that-is-long-enough-456');
		expect(sealer.open(other.seal('secret', 'k'), 'k')).toBeNull();
	});

	it('refuses a short secret', () => {
		expect(() => new Sealer('short')).toThrow(/32 characters/);
	});
});
