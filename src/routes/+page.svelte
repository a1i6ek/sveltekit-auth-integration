<script lang="ts">
	import ProductCard from '#lib/components/ProductCard.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

{#if data.signinError}
	<p class="alert">Sign-in failed: {data.signinError}</p>
{/if}
{#if form && 'message' in form}
	<p class="alert">{form.message}</p>
{/if}

<form class="filters" method="GET">
	<input type="search" name="q" placeholder="Search products" value={data.q} />
	<select name="category" value={data.category}>
		<option value="">All categories</option>
		{#each data.categories as category (category)}
			<option value={category}>{category}</option>
		{/each}
	</select>
	<button>Search</button>
</form>

{#if data.products.length === 0}
	<p class="muted">No products match.</p>
{/if}

<section class="grid">
	{#each data.products as product (product.id)}
		<ProductCard {product} liked={data.liked.includes(product.id)} signedIn={!!data.user} />
	{/each}
</section>
