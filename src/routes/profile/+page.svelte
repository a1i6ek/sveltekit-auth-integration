<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatDate } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let address = $derived(data.profile.shippingAddress);
	let id = $derived(data.identity);
	const json = (value: unknown) => JSON.stringify(value, null, 2);
	const seconds = (at: number) => Math.round((at - Date.now()) / 1000);
</script>

<h1>Profile</h1>
{#if form?.message}<p class="alert">{form.message}</p>{/if}
{#if form && 'saved' in form}<p class="notice">Saved.</p>{/if}
{#if form && 'refreshed' in form}<p class="notice">
		Tokens refreshed (the refresh token rotated).
	</p>{/if}

<div class="columns">
	<section class="card">
		<h2>Who you are</h2>
		<p class="muted small">From the identity server: the ID token and userinfo.</p>
		<dl>
			<dt>Name</dt>
			<dd>{id.name || '—'}</dd>
			<dt>Username</dt>
			<dd>{id.preferred_username || '—'}</dd>
			<dt>Email</dt>
			<dd>
				{id.email || '—'}
				{#if id.email}<span class="tag">{id.email_verified ? 'verified' : 'unverified'}</span>{/if}
			</dd>
			<dt>Phone</dt>
			<dd>
				{id.phone_number || '—'}
				{#if id.phone_number}<span class="tag">
						{id.phone_number_verified ? 'verified' : 'unverified'}
					</span>{/if}
			</dd>
			<dt>Subject</dt>
			<dd><code>{id.sub}</code></dd>
			<dt>Roles</dt>
			<dd>{(id.roles ?? []).join(', ') || '—'}</dd>
			<dt>Signed in</dt>
			<dd>{id.auth_time ? formatDate(id.auth_time * 1000) : '—'} ({(id.amr ?? []).join(', ')})</dd>
		</dl>
		<div class="row">
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the identity server, another site -->
			<a class="button secondary" href={data.accountUrl} target="_blank" rel="noopener">
				Manage account at the identity server
			</a>
			<form method="GET" action="/auth/login" data-sveltekit-reload>
				<input type="hidden" name="prompt" value="login" />
				<input type="hidden" name="returnTo" value="/profile" />
				<button class="secondary">Sign in again</button>
			</form>
		</div>
	</section>

	<section class="card">
		<h2>Shipping</h2>
		<p class="muted small">Kept by the store API, keyed on your subject.</p>
		<form
			method="POST"
			action="?/save"
			use:enhance={() =>
				async ({ update }) =>
					update({ reset: false })}
		>
			<label>
				Full name <input name="fullName" required value={address?.fullName ?? id.name ?? ''} />
			</label>
			<label>Address <input name="line1" required value={address?.line1 ?? ''} /></label>
			<div class="row">
				<label>City <input name="city" required value={address?.city ?? ''} /></label>
				<label>Postal code <input name="postalCode" value={address?.postalCode ?? ''} /></label>
			</div>
			<div class="row">
				<label>Country <input name="country" required value={address?.country ?? ''} /></label>
				<label>Phone <input name="phone" value={address?.phone ?? id.phone_number ?? ''} /></label>
			</div>
			<label class="check">
				<input type="checkbox" name="newsletter" checked={data.profile.newsletter} /> Send me the newsletter
			</label>
			<button>Save</button>
		</form>
	</section>
</div>

<section class="card">
	<h2>Tokens <span class="muted small">(for testing the identity server)</span></h2>
	<dl>
		<dt>Sign-in request</dt>
		<dd>
			{data.tokens.signInMethod === 'par'
				? 'pushed first (PAR): the browser carried only a request_uri'
				: 'in the authorize URL (no PAR)'}
		</dd>
		<dt>Scope granted</dt>
		<dd><code>{data.tokens.scope}</code></dd>
		<dt>Access token</dt>
		<dd>
			expires in {seconds(data.tokens.accessExpiresAt)} s · {String(data.tokens.accessHeader.typ)} · {String(
				data.tokens.accessHeader.alg
			)}
		</dd>
		<dt>Refresh token</dt>
		<dd>
			{data.tokens.hasRefreshToken
				? `yes, rotated ${data.tokens.refreshCount} times`
				: 'none (offline_access not granted?)'}
		</dd>
		<dt>Session</dt>
		<dd>
			since {formatDate(data.tokens.createdAt)}{#if data.tokens.refreshedAt}, last refresh {formatDate(
					data.tokens.refreshedAt
				)}{/if} · {data.tokens.liveSessions} live in this app
		</dd>
	</dl>
	<form method="POST" action="?/refresh" use:enhance>
		<button class="secondary" disabled={!data.tokens.hasRefreshToken}>Refresh tokens now</button>
	</form>

	<details>
		<summary>Access token claims (as this app received them)</summary>
		<pre>{json(data.tokens.accessClaims)}</pre>
	</details>
	<details>
		<summary>What the store API sees</summary>
		<pre>{json(data.apiView)}</pre>
	</details>
	<details>
		<summary>ID token claims</summary>
		<pre>{json(data.tokens.idClaims)}</pre>
	</details>
	<details>
		<summary>Userinfo</summary>
		<pre>{json(data.userinfo)}</pre>
	</details>
</section>
