<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatDate, formatPrice } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<h1>Orders</h1>
{#if data.orders.length === 0}
	<p class="muted">No orders yet.</p>
{:else}
	<table>
		<thead><tr><th>Order</th><th>Placed</th><th>Items</th><th>Total</th><th>Status</th></tr></thead>
		<tbody>
			{#each data.orders as order (order.id)}
				<tr>
					<td><a href={resolve('/orders/[id]', { id: order.id })}>{order.id}</a></td>
					<td>{formatDate(order.createdAt)}</td>
					<td>{order.items.map((i) => i.emoji).join(' ')}</td>
					<td>{formatPrice(order.total)}</td>
					<td><span class="tag status-{order.status.toLowerCase()}">{order.status}</span></td>
				</tr>
			{/each}
		</tbody>
	</table>
{/if}
