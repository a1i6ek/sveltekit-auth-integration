<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { formatPrice } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<h1>Cart</h1>
{#if form?.message}
	<p class="alert">{form.message}</p>
{/if}

{#if data.lines.length === 0}
	<p class="muted">Your cart is empty. <a href={resolve('/')}>Go shopping</a>.</p>
{:else}
	<table>
		<thead><tr><th>Product</th><th>Price</th><th>Quantity</th><th>Subtotal</th></tr></thead>
		<tbody>
			{#each data.lines as { product, quantity } (product.id)}
				<tr>
					<td>{product.emoji} {product.name}</td>
					<td>{formatPrice(product.price)}</td>
					<td>
						<form method="POST" action="?/update" use:enhance class="row">
							<input type="hidden" name="productId" value={product.id} />
							<input type="number" name="quantity" min="0" max="99" value={quantity} />
							<button class="secondary">Update</button>
						</form>
					</td>
					<td>{formatPrice(product.price * quantity)}</td>
				</tr>
			{/each}
		</tbody>
		<tfoot>
			<tr><td colspan="3">Total</td><td><strong>{formatPrice(data.total)}</strong></td></tr>
		</tfoot>
	</table>

	<section class="card">
		{#if !data.user}
			<p>Sign in to place your order. Your cart stays.</p>
			<form method="GET" action="/auth/login" data-sveltekit-reload>
				<input type="hidden" name="returnTo" value="/cart" />
				<button>Sign in to check out</button>
			</form>
		{:else if !data.shippingAddress}
			<p>Add a shipping address to <a href={resolve('/profile')}>your profile</a> first.</p>
		{:else}
			<p>
				Ship to {data.shippingAddress.fullName}, {data.shippingAddress.line1},
				{data.shippingAddress.city}, {data.shippingAddress.country}
			</p>
			<form method="POST" action="?/checkout">
				<button>Place order</button>
			</form>
		{/if}
	</section>
{/if}
