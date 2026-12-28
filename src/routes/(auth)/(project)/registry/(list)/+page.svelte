<script lang="ts">
	import type { PageData } from './$types'
	import ErrorRow from '#lib/components/ErrorRow.svelte'
	import NoDataRow from '#lib/components/NoDataRow.svelte'
	import GuardedButton from '#lib/components/GuardedButton.svelte'
	import RegistryGcModal from '#lib/components/RegistryGcModal.svelte'
	import * as modal from '#lib/modal/index.ts'
	import * as format from '#lib/format/index.ts'
	import api from '#lib/api/index.ts'

	const { data }: { data: PageData } = $props()

	const project = $derived(data.project)
	const repositories = $derived(data.repositories)
	const error = $derived(data.error)

	let gcModal = $state<RegistryGcModal>()

	function deleteRepository(name: string) {
		modal.confirm({
			title: `Delete "${name}"?`,
			yes: 'Delete',
			callback: async () => {
				const resp = await api.invoke('registry.delete', { project, repository: name }, fetch)
				if (!resp.ok) {
					modal.error({ error: resp.error })
					return
				}
				await api.invalidate('registry.list')
			}
		})
	}
</script>

<div class="page-head">
	<div>
		<h4><strong>Registry</strong></h4>
		<p class="page-sub">Container image registry</p>
	</div>
	<div class="flex gap-3">
		<GuardedButton
			permission="registry.push"
			class="button is-variant-secondary is-icon-left"
			onclick={() => gcModal?.open()}
		>
			<i class="fa-solid fa-broom"></i>
			Garbage collect
		</GuardedButton>
		<a class="button is-variant-secondary is-icon-left" href={`/registry/usage?project=${project}`}>
			<i class="fa-solid fa-chart-line"></i>
			Usage
		</a>
	</div>
</div>

<RegistryGcModal bind:this={gcModal} {project} />
<div class="panel is-level-300">
	<div class="table-container">
		<table class="table is-variant-compact">
			<thead>
				<tr>
					<th>Repository</th>
					<th class="is-collapse is-align-right">Manifests</th>
					<th class="is-collapse is-align-right">Tags</th>
					<th class="is-collapse is-align-right">Size</th>
					<th class="is-collapse is-align-right"></th>
				</tr>
			</thead>
			<tbody>
				{#each repositories as repo (repo.name)}
					<tr>
						<td>
							<a class="link cell-name" href="/registry/detail?project={project}&repository={repo.name}">
								{repo.name}
							</a>
						</td>
						<td class="is-align-right">{format.count(repo.manifests)}</td>
						<td class="is-align-right">{format.count(repo.tags)}</td>
						<td class="is-align-right">{format.storage(repo.size)}</td>
						<td>
							<GuardedButton
								permission="registry.push"
								class="icon-button"
								aria-label="Remove"
								onclick={() => deleteRepository(repo.name)}
							>
								<i class="fa-solid fa-trash-alt"></i>
							</GuardedButton>
						</td>
					</tr>
				{/each}
				<NoDataRow span={5} list={repositories} {error} />
				<ErrorRow span={5} {error} />
			</tbody>
		</table>
	</div>
</div>
