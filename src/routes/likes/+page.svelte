<script lang="ts">
	import ProductCard from '#lib/components/ProductCard.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<h1>Likes</h1>
{#if data.products.length === 0}
	<p class="muted">Nothing liked yet: tap ♡ on a product.</p>
{/if}
<section class="grid">
	{#each data.products as product (product.id)}
		<ProductCard {product} liked signedIn />
	{/each}
</section>
