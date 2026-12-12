<script lang="ts">
	import favicon from '#lib/assets/favicon.svg';
	import '#lib/styles/app.css';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();

	const active = (path: string) =>
		page.url.pathname === path || (path !== '/' && page.url.pathname.startsWith(path + '/'));
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Avtotet Store</title>
</svelte:head>

<header class="topbar">
	<a class="brand" href={resolve('/')}>🛍️ Avtotet Store</a>
	<nav>
		<a href={resolve('/')} class:active={active('/')}>Shop</a>
		{#if data.user}
			<a href={resolve('/likes')} class:active={active('/likes')}>Likes</a>
			<a href={resolve('/orders')} class:active={active('/orders')}>Orders</a>
			<a href={resolve('/profile')} class:active={active('/profile')}>Profile</a>
			<a href={resolve('/playground')} class:active={active('/playground')}>Playground</a>
			{#if data.user.isAdmin}
				<a href={resolve('/admin')} class:active={active('/admin')}>Manage</a>
			{/if}
		{/if}
		<a href={resolve('/cart')} class:active={active('/cart')}>
			Cart{#if data.cartCount}<span class="badge">{data.cartCount}</span>{/if}
		</a>
	</nav>
	<div class="account">
		{#if data.user}
			<span class="muted">Hi, {data.user.name}</span>
			<form method="POST" action="/auth/logout" data-sveltekit-reload>
				<button class="secondary">Sign out</button>
			</form>
		{:else}
			<form method="GET" action="/auth/login" data-sveltekit-reload>
				<input type="hidden" name="returnTo" value={page.url.pathname + page.url.search} />
				<button>Sign in</button>
			</form>
		{/if}
	</div>
</header>

<main>
	{@render children()}
</main>
