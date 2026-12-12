<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { formatDate, formatPrice } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let order = $derived(data.order);
</script>

<p><a href={resolve('/orders')}>← All orders</a></p>
{#if data.placed}
	<p class="notice">Thank you! Your order is placed.</p>
{/if}
{#if form?.message}
	<p class="alert">{form.message}</p>
{/if}

<section class="card">
	<h1>Order {order.id}</h1>
	<p class="muted">
		{formatDate(order.createdAt)} ·
		<span class="tag status-{order.status.toLowerCase()}">{order.status}</span> · placed by
		<code>{order.placedBy}</code>
	</p>
	<table>
		<thead><tr><th>Product</th><th>Price</th><th>Qty</th><th>Subtotal</th></tr></thead>
		<tbody>
			{#each order.items as item (item.productId)}
				<tr>
					<td>{item.emoji} {item.name}</td>
					<td>{formatPrice(item.unitPrice)}</td>
					<td>{item.quantity}</td>
					<td>{formatPrice(item.subtotal)}</td>
				</tr>
			{/each}
		</tbody>
		<tfoot>
			<tr><td colspan="3">Total</td><td><strong>{formatPrice(order.total)}</strong></td></tr>
		</tfoot>
	</table>
	<p>
		Ship to: {order.shipTo.fullName}, {order.shipTo.line1}, {order.shipTo.postalCode}
		{order.shipTo.city}, {order.shipTo.country}
	</p>
	{#if order.status === 'PLACED'}
		<form method="POST" action="?/cancel" use:enhance>
			<button class="danger">Cancel order</button>
		</form>
	{/if}
</section>
