<script lang="ts">
	import ProductCard from '#lib/components/ProductCard.svelte';
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<p><a href={resolve('/')}>← All products</a></p>
{#if form && 'message' in form}
	<p class="alert">{form.message}</p>
{/if}
{#if form && 'added' in form}
	<p class="notice">Added to your <a href={resolve('/cart')}>cart</a>.</p>
{/if}
<div class="narrow">
	<ProductCard product={data.product} liked={data.liked} signedIn={!!data.user} />
</div>
