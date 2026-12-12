<script lang="ts">
	import { can, timeLeft } from '#lib/auth.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<h1>Playground</h1>
<p class="muted">
	Each row is a call this app just made to the store API's example routes (<code>
		/api/examples
	</code>), as you or as nobody. Reload to call again; change your scopes or roles in the admin
	panel and sign in again to see answers change.
</p>

<section class="card">
	<h2>You</h2>
	<dl class="facts">
		<dt>Name</dt>
		<dd>{data.user?.name}</dd>
		<dt>Scopes</dt>
		<dd>
			{#each data.user?.scopes ?? [] as scope (scope)}<code>{scope}</code>
			{/each}
		</dd>
		<dt>Roles</dt>
		<dd>
			{#each data.user?.roles ?? [] as role (role)}<code>{role}</code>
			{:else}<span class="muted">none</span>{/each}
		</dd>
		<dt>Global roles</dt>
		<dd>
			{#each data.user?.globalRoles ?? [] as role (role)}<code>{role}</code>
			{:else}<span class="muted">none</span>{/each}
		</dd>
		<dt>Access token</dt>
		<dd>
			{timeLeft(data.token.accessSecondsLeft)} left, refreshed {data.token.refreshCount}
			{data.token.refreshCount === 1 ? 'time' : 'times'}{#if !data.token.canRefresh}, cannot be
				refreshed{/if}
		</dd>
		<dt>Session</dt>
		<dd>{timeLeft(data.token.sessionSecondsLeft)} left</dd>
		<dt>can(user, …)</dt>
		<dd>
			store.write: <strong>{can(data.user, { scope: 'store.write' }) ? 'yes' : 'no'}</strong>,
			store-admin role: <strong>{can(data.user, { role: 'store-admin' }) ? 'yes' : 'no'}</strong>
		</dd>
	</dl>
</section>

{#each data.results as call, i (i)}
	<section class="card call">
		<header>
			<span class={['status', call.result.ok ? 'ok' : 'refused']}>
				{call.result.status}
			</span>
			<code>GET {call.path}</code>
			<span class="muted">{call.anonymous ? 'no token' : 'your token'}</span>
		</header>
		<p class="muted">{call.what}</p>
		{#if call.result.ok}
			<pre>{JSON.stringify(call.result.data, null, 2)}</pre>
		{:else}
			<p>{call.result.message}</p>
			{#if call.result.wwwAuthenticate}<pre>WWW-Authenticate: {call.result
						.wwwAuthenticate}</pre>{/if}
		{/if}
	</section>
{/each}

<style>
	.facts {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: 0.35rem 1rem;
		margin: 0;
	}
	.facts dt {
		color: var(--muted, #8a8f98);
	}
	.facts dd {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		align-items: baseline;
	}
	.call header {
		display: flex;
		gap: 0.75rem;
		align-items: center;
		flex-wrap: wrap;
	}
	.status {
		font-weight: 700;
		padding: 0.1rem 0.5rem;
		border-radius: 0.4rem;
	}
	.status.ok {
		background: #1f6f43;
		color: #fff;
	}
	.status.refused {
		background: #8a2c2c;
		color: #fff;
	}
	pre {
		overflow-x: auto;
		max-height: 18rem;
		font-size: 0.8rem;
		margin: 0.5rem 0 0;
	}
	.card {
		margin-top: 1rem;
	}
</style>
