import { describe, expect, it } from 'vitest';
import { MemoryStorage } from './memory.ts';

function clocked() {
	let now = 1_000_000;
	return { storage: new MemoryStorage(() => now), pass: (ms: number) => (now += ms) };
}

describe('MemoryStorage', () => {
	it('forgets an entry when its time is up', async () => {
		const { storage, pass } = clocked();
		await storage.set('k', 'v', 100);
		pass(99);
		expect(await storage.get('k')).toBe('v');
		pass(1);
		expect(await storage.get('k')).toBeNull();
	});

	it('adds only what is absent, or expired', async () => {
		const { storage, pass } = clocked();
		expect(await storage.add('jti', '1', 100)).toBe(true);
		expect(await storage.add('jti', '1', 100)).toBe(false);
		pass(100);
		expect(await storage.add('jti', '1', 100)).toBe(true);
	});

	it('hands a taken value to one caller only', async () => {
		const { storage } = clocked();
		await storage.set('login', 'state', 100);
		expect(await storage.take('login')).toBe('state');
		expect(await storage.take('login')).toBeNull();
	});

	it('keeps an index as long as its newest member', async () => {
		const { storage, pass } = clocked();
		await storage.index('of-ada', 'a', 100);
		pass(50);
		await storage.index('of-ada', 'b', 100);
		pass(60);
		expect(await storage.members('of-ada')).toEqual(['a', 'b']);
		pass(40);
		expect(await storage.members('of-ada')).toEqual([]);
	});

	it('deletes several keys at once', async () => {
		const { storage } = clocked();
		await storage.set('a', '1', 100);
		await storage.set('b', '2', 100);
		await storage.delete('a', 'b');
		expect([await storage.get('a'), await storage.get('b')]).toEqual([null, null]);
	});
});
