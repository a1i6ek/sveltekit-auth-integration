<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { formatPrice } from '#lib/format.ts';
	import type { Product } from '#lib/types.ts';

	let { product, liked, signedIn }: { product: Product; liked: boolean; signedIn: boolean } =
		$props();
</script>

<article class="product">
	<a class="product-image" href={resolve('/products/[id]', { id: product.id })}>{product.emoji}</a>
	<div class="product-body">
		<span class="tag">{product.category}</span>
		<h3><a href={resolve('/products/[id]', { id: product.id })}>{product.name}</a></h3>
		<p class="muted">{product.description}</p>
		<div class="product-footer">
			<strong>{formatPrice(product.price)}</strong>
			<span class="muted small">
				{product.stock > 0 ? `${product.stock} in stock` : 'Sold out'}
			</span>
		</div>
		<div class="row">
			<form method="POST" action="?/addToCart" use:enhance>
				<input type="hidden" name="productId" value={product.id} />
				<button disabled={product.stock === 0}>Add to cart</button>
			</form>
			{#if signedIn}
				<form method="POST" action="?/like" use:enhance>
					<input type="hidden" name="productId" value={product.id} />
					<input type="hidden" name="liked" value={String(liked)} />
					<button class="icon" class:liked aria-label={liked ? 'Unlike' : 'Like'}>
						{liked ? '♥' : '♡'}
					</button>
				</form>
			{/if}
		</div>
	</div>
</article>
