import type { Storage } from './storage.ts';

type Entry = { value: string | Set<string>; expiresAt: number };

/** In this process only: a restart forgets everything, and instances share nothing. */
export class MemoryStorage implements Storage {
	private readonly entries = new Map<string, Entry>();

	constructor(private readonly now: () => number = Date.now) {}

	private live(key: string): Entry | undefined {
		const entry = this.entries.get(key);
		if (entry && entry.expiresAt <= this.now()) {
			this.entries.delete(key);
			return undefined;
		}
		return entry;
	}

	private sweep() {
		const now = this.now();
		for (const [key, entry] of this.entries) if (entry.expiresAt <= now) this.entries.delete(key);
	}

	get(key: string) {
		const value = this.live(key)?.value;
		return Promise.resolve(typeof value === 'string' ? value : null);
	}

	set(key: string, value: string, ttlMs: number) {
		if (this.entries.size % 256 === 0) this.sweep();
		this.entries.set(key, { value, expiresAt: this.now() + ttlMs });
		return Promise.resolve();
	}

	async add(key: string, value: string, ttlMs: number) {
		if (this.live(key)) return false;
		await this.set(key, value, ttlMs);
		return true;
	}

	async take(key: string) {
		const value = await this.get(key);
		this.entries.delete(key);
		return value;
	}

	delete(...keys: string[]) {
		for (const key of keys) this.entries.delete(key);
		return Promise.resolve();
	}

	index(set: string, member: string, ttlMs: number) {
		const entry = this.live(set);
		const members = entry?.value instanceof Set ? entry.value : new Set<string>();
		members.add(member);
		const expiresAt = Math.max(entry?.expiresAt ?? 0, this.now() + ttlMs);
		this.entries.set(set, { value: members, expiresAt });
		return Promise.resolve();
	}

	members(set: string) {
		const value = this.live(set)?.value;
		return Promise.resolve(value instanceof Set ? [...value] : []);
	}
}
