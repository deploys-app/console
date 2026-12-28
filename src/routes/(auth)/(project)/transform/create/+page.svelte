<script lang="ts">
	import type { PageData } from './$types'
	import { goto } from '$app/navigation'
	import * as modal from '#lib/modal/index.ts'
	import api from '#lib/api/index.ts'
	import Select from '#lib/components/Select.svelte'
	import GuardedButton from '#lib/components/GuardedButton.svelte'

	const { data }: { data: PageData } = $props()

	const project = $derived(data.project)
	const locations = $derived(data.locations)

	const form = $state({
		location: '',
		description: ''
	})

	let saving = $state(false)

	async function save(e: SubmitEvent) {
		e.preventDefault()
		if (saving) return

		saving = true
		try {
			const resp = await api.invoke(
				'transform.set',
				{
					project,
					location: form.location,
					description: form.description,
					transforms: []
				},
				fetch
			)
			if (!resp.ok) {
				modal.error({ error: resp.error })
				return
			}
			goto(`/transform/manage?project=${project}&location=${encodeURIComponent(form.location)}`)
		} finally {
			saving = false
		}
	}

	function cancel() {
		goto(`/transform?project=${project}`)
	}
</script>

<div class="breadcrumb">
	<div class="breadcrumb-item">
		<a href={`/transform?project=${project}`} class="link"><h6>Transform</h6></a>
	</div>
	<div class="breadcrumb-item">
		<h6>Configure</h6>
	</div>
</div>

<br />

<div class="page-head">
	<div>
		<h4><strong>Configure transform</strong></h4>
		<p class="page-sub">Enable request/response transforms in a location.</p>
	</div>
</div>

<div class="panel is-level-300 grid gap-6">
	{#if locations.length === 0}
		<p class="text-content/60">
			Every location already has transform configured. Manage an existing one from the <a
				href={`/transform?project=${project}`}
				class="link">transform list</a
			>.
		</p>
	{:else}
		<form class="grid gap-4 w-full" onsubmit={save}>
			<div class="field">
				<label for="input-location">Location</label>
				<Select
					id="input-location"
					bind:value={form.location}
					required
					placeholder="Select Location"
					options={locations.map((it) => ({ value: it.id, label: it.id }))}
				/>
			</div>
			<div class="field">
				<label for="input-description">Description</label>
				<div class="input">
					<input id="input-description" bind:value={form.description} placeholder="Optional description" />
				</div>
			</div>

			<hr />

			<div class="flex gap-3">
				<GuardedButton permission="transform.set" type="submit" loading={saving}>Save</GuardedButton>
				<button type="button" class="button is-variant-secondary" onclick={cancel}>Cancel</button>
			</div>
		</form>
	{/if}
</div>
