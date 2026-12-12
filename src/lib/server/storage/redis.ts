import { createClient } from 'redis';
import type { Storage } from './storage.ts';

const connect = (url: string) => createClient({ url });
type Client = ReturnType<typeof connect>;

/** Redis, shared by every instance of the app; keys are prefixed so one Redis can serve others. */
export class RedisStorage implements Storage {
	private readonly ready: Promise<Client>;

	constructor(
		url: string,
		private readonly prefix = 'store-web:'
	) {
		const client = connect(url);
		client.on('error', (error: unknown) => console.error('[storage] redis:', error));
		this.ready = client.connect();
	}

	private key(key: string) {
		return this.prefix + key;
	}

	async get(key: string) {
		return (await this.ready).get(this.key(key));
	}

	async set(key: string, value: string, ttlMs: number) {
		await (
			await this.ready
		).set(this.key(key), value, { expiration: { type: 'PX', value: ttlMs } });
	}

	async add(key: string, value: string, ttlMs: number) {
		const reply = await (
			await this.ready
		).set(this.key(key), value, { condition: 'NX', expiration: { type: 'PX', value: ttlMs } });
		return reply === 'OK';
	}

	async take(key: string) {
		return (await this.ready).getDel(this.key(key));
	}

	async delete(...keys: string[]) {
		if (keys.length) await (await this.ready).del(keys.map((key) => this.key(key)));
	}

	async index(set: string, member: string, ttlMs: number) {
		const key = this.key(set);
		// NX gives a new set its TTL; GT only ever lengthens it.
		await (
			await this.ready
		)
			.multi()
			.sAdd(key, member)
			.pExpire(key, ttlMs, 'NX')
			.pExpire(key, ttlMs, 'GT')
			.exec();
	}

	async members(set: string) {
		return (await this.ready).sMembers(this.key(set));
	}
}
