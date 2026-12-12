<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
</script>

<section class="card narrow">
	<h1>{page.status}</h1>
	<p>{page.error?.message}</p>
	<p><a href={resolve('/')}>Back to the shop</a></p>
</section>
