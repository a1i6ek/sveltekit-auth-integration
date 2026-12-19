import { defineEnvVars } from '@sveltejs/kit/env';
import { building } from '$app/env';

const optional = (fallback: string) => (value: string | undefined) => value || fallback;
const required = (name: string) => (value: string | undefined) => {
	if (!value && !building) throw new Error(`${name} is required: see .env.example`);
	return value ?? '';
};

export const variables = defineEnvVars({
	ISSUER: {
		description: 'The identity server: its issuer, the sign-in app address',
		schema: optional('http://localhost:5173')
	},
	ACCOUNT_URL: {
		description: "Where people manage their own account: the identity server's account app",
		schema: optional('http://localhost:5174')
	},
	CLIENT_ID: {
		description: 'The client ID of the "web" application registered in the admin panel',
		schema: required('CLIENT_ID')
	},
	CLIENT_SECRET: {
		description: 'Its client secret (client_secret_basic), shown once in the admin panel',
		schema: required('CLIENT_SECRET')
	},
	APP_URL: {
		description: "This app's own address; the callback is APP_URL/auth/callback",
		schema: optional('http://localhost:5180')
	},
	STORE_API_URL: { description: 'The store API', schema: optional('http://localhost:8088') },
	STORE_API_RESOURCE: {
		description: "The store API's identifier (RFC 8707 resource)",
		schema: optional('http://localhost:8081')
	},
	SCOPES: {
		description: 'Scopes asked for at sign-in',
		schema: optional('openid profile email phone offline_access roles store.read store.write')
	},
	ADMIN_ROLE: {
		description: 'The application role that may manage the catalogue',
		schema: optional('store-admin')
	},
	REDIS_URL: {
		description:
			'Where sessions live, shared by every instance (redis://…). Unset: in this process, lost on restart',
		schema: optional('')
	},
	SESSION_SECRET: {
		description:
			'At least 32 characters; seals sessions at rest (AES-256-GCM). Required in production',
		schema: optional('')
	}
});
