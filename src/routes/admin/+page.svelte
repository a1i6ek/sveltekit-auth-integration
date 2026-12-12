<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<h1>Manage catalogue</h1>
<p class="muted">
	Needs the <code>store-admin</code> role and the <code>store.write</code> scope: the store API checks
	both.
</p>
{#if form?.message}<p class="alert">{form.message}</p>{/if}

<section class="card">
	<h2>New product</h2>
	<form method="POST" action="?/create" use:enhance class="row wrap">
		<input name="emoji" placeholder="📦" size="3" />
		<input name="name" placeholder="Name" required />
		<input name="category" placeholder="Category" />
		<input name="price" type="number" step="0.01" min="0" placeholder="Price" required />
		<input name="stock" type="number" min="0" placeholder="Stock" />
		<input name="description" placeholder="Description" />
		<button>Add</button>
	</form>
</section>

<table>
	<thead><tr><th></th><th>Name</th><th>Price</th><th>Stock</th><th></th></tr></thead>
	<tbody>
		{#each data.products as product (product.id)}
			<tr>
				<td>{product.emoji}</td>
				<td>{product.name} <span class="muted small">{product.category}</span></td>
				<td colspan="2">
					<form method="POST" action="?/update" use:enhance class="row">
						<input type="hidden" name="id" value={product.id} />
						<input
							name="price"
							type="number"
							step="0.01"
							min="0"
							value={product.price}
							aria-label="Price"
						/>
						<input name="stock" type="number" min="0" value={product.stock} aria-label="Stock" />
						<button class="secondary">Save</button>
					</form>
				</td>
				<td>
					<form method="POST" action="?/delete" use:enhance>
						<input type="hidden" name="id" value={product.id} />
						<button class="danger">Delete</button>
					</form>
				</td>
			</tr>
		{/each}
	</tbody>
</table>
