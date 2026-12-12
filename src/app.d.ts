// See https://svelte.dev/docs/kit/types#app.d.ts
import type { Session } from '#lib/server/auth/session.ts';

declare global {
	namespace App {
		interface Locals {
			session: Session | null;
		}
	}
}

export {};
