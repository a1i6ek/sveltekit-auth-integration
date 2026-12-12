import { randomBytes } from 'node:crypto';
import { building, dev } from '$app/env';
import { REDIS_URL, SESSION_SECRET } from '$app/env/private';
import { Sealer } from '../security/seal.ts';
import { MemoryStorage } from './memory.ts';
import { RedisStorage } from './redis.ts';
import type { Storage } from './storage.ts';

/** JSON values kept sealed: they hold tokens and PKCE verifiers. */
export class SealedJsonStorage {
	constructor(
		readonly raw: Storage,
		private readonly sealer: Sealer
	) {}

	async get<T>(key: string): Promise<T | null> {
		return this.parse<T>(key, await this.raw.get(key));
	}

	async set(key: string, value: unknown, ttlMs: number) {
		await this.raw.set(key, this.sealer.seal(JSON.stringify(value), key), ttlMs);
	}

	async take<T>(key: string): Promise<T | null> {
		return this.parse<T>(key, await this.raw.take(key));
	}

	private parse<T>(key: string, sealed: string | null): T | null {
		const json = sealed && this.sealer.open(sealed, key);
		return json ? (JSON.parse(json) as T) : null;
	}
}

let storage: SealedJsonStorage | undefined;

/**
 * Redis when REDIS_URL is set, else this process's memory. In production SESSION_SECRET is
 * required; in development a missing one is made up per process, signing everyone out on
 * restart, as the memory store does anyway.
 */
export function appStorage(): SealedJsonStorage {
	if (storage) return storage;

	if (!SESSION_SECRET && !dev && !building) {
		throw new Error('SESSION_SECRET is required in production: see .env.example');
	}
	const sealer = new Sealer(SESSION_SECRET || randomBytes(32).toString('base64url'));

	if (REDIS_URL) {
		storage = new SealedJsonStorage(new RedisStorage(REDIS_URL), sealer);
	} else {
		if (!dev) {
			console.warn(
				'[storage] REDIS_URL is not set: sessions live in this process only, lost on restart and not shared between instances'
			);
		}
		storage = new SealedJsonStorage(new MemoryStorage(), sealer);
	}
	return storage;
}
