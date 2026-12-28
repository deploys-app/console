<script lang="ts">
	import type { PageData } from './$types'
	import { goto } from '$app/navigation'
	import * as modal from '#lib/modal/index.ts'
	import api from '#lib/api/index.ts'
	import Select from '#lib/components/Select.svelte'
	import GuardedButton from '#lib/components/GuardedButton.svelte'

	const { data }: { data: PageData } = $props()

	const locations = $derived(data.locations)

	const project = $derived(data.project)

	const form = $state({
		name: '',
		location: '',
		gsa: ''
	})

	let saving = $state(false)

	async function save(e: Event) {
		e.preventDefault()

		if (saving) {
			return
		}

		saving = true
		try {
			const resp = await api.invoke(
				'workloadIdentity.create',
				{
					project,
					location: form.location,
					name: form.name,
					gsa: form.gsa
				},
				fetch
			)
			if (!resp.ok) {
				modal.error({ error: resp.error })
				return
			}
			goto(`/workload-identity?project=${project}`)
		} finally {
			saving = false
		}
	}
</script>

<div class="breadcrumb">
	<div class="breadcrumb-item">
		<a href={`/workload-identity?project=${project}`} class="link"><h6>Workload Identities</h6></a>
	</div>
	<div class="breadcrumb-item">
		<h6>Create</h6>
	</div>
</div>

<br />
<div class="page-head">
	<div>
		<h4><strong>Create workload identity</strong></h4>
		<p class="page-sub">Map a workload to a Google service account for GCP access.</p>
	</div>
</div>

<div class="panel is-level-300 grid gap-6">
	<form class="grid gap-4 w-full" onsubmit={save}>
		<div class="field">
			<label for="input-name">Name</label>
			<div class="input">
				<input id="input-name" placeholder="name" bind:value={form.name} />
			</div>
		</div>
		<div class="field">
			<label for="input-location">Location</label>
			<Select
				id="input-location"
				bind:value={form.location}
				required
				placeholder="Select Location"
				options={locations.filter((it) => it.features.workloadIdentity).map((it) => ({ value: it.id, label: it.id }))}
			/>
		</div>
		<div class="field">
			<label for="input-gsa">GSA</label>
			<div class="input">
				<input id="input-gsa" placeholder="email gsa" bind:value={form.gsa} />
			</div>
		</div>
		<hr />
		<GuardedButton permission="workloadidentity.create" type="submit" class="button mr-auto" loading={saving}
			>Create</GuardedButton
		>
	</form>
</div>
