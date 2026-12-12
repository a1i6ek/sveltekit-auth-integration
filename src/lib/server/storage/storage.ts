/**
 * Where sessions, sign-ins in progress and seen logout tokens are kept: in this process
 * (development, one instance) or in Redis (production, any number of instances, survives a
 * restart). Every entry expires.
 */
export interface Storage {
	get(key: string): Promise<string | null>;
	set(key: string, value: string, ttlMs: number): Promise<void>;
	/** Sets only if absent; whether it did. */
	add(key: string, value: string, ttlMs: number): Promise<boolean>;
	/** Reads and deletes in one step, so only one caller gets the value. */
	take(key: string): Promise<string | null>;
	delete(...keys: string[]): Promise<void>;
	/** Adds to a set of keys (an index), which lives as long as its newest member. */
	index(set: string, member: string, ttlMs: number): Promise<void>;
	members(set: string): Promise<string[]>;
}
