<script lang="ts">
	import { untrack } from 'svelte'
	import { page } from '$app/state'
	import { goto } from '$app/navigation'
	import api from '#lib/api/index.ts'
	import Chart from '#lib/components/Chart.svelte'
	import MetricsLoading from '#lib/components/MetricsLoading.svelte'
	import Select from '#lib/components/Select.svelte'
	import type { MetricSeries } from '#lib/charts/util.ts'

	/**
	 * Daily project-level usage charts read from the project.metrics RPC. CPU,
	 * memory, disk and replicas are per-day average levels; egress is the day's
	 * origin bytes (pod + WAF), cache egress is the day's edge-cache HIT bytes
	 * (split out so cache offload is visible); static storage is the day's gauge.
	 */

	interface Props {
		project: string
	}

	const { project }: Props = $props()

	const rangeOptions = [
		{ value: '7d', label: '7 Days' },
		{ value: '30d', label: '30 Days' },
		{ value: '90d', label: '90 Days' }
	]

	const filter = $state({
		range: page.url.searchParams.get('range') || '30d'
	})

	let cpu = $state<MetricSeries[]>([])
	let memory = $state<MetricSeries[]>([])
	let egress = $state<MetricSeries[]>([])
	let cacheEgress = $state<MetricSeries[]>([])
	let replica = $state<MetricSeries[]>([])
	let disk = $state<MetricSeries[]>([])
	let storage = $state<MetricSeries[]>([])
	let loading = $state(true)
	let requestID = 0

	async function fetchMetrics() {
		const id = ++requestID
		// `range` is read untracked so the project-keyed effect below isn't also
		// triggered by range changes — those refresh via the Select's onchange.
		const range = untrack(() => filter.range)
		loading = true
		try {
			const resp: Api.Response<Api.ProjectMetricsResult> = await api.invoke(
				'project.metrics',
				{ project, timeRange: range },
				fetch
			)
			if (id !== requestID || !resp.ok) return

			cpu = [{ prefix: 'CPU', lines: resp.result.cpuUsage ?? [] }]
			memory = [{ prefix: 'Memory', lines: resp.result.memory ?? [] }]
			egress = [{ prefix: 'Egress', lines: resp.result.egress ?? [] }]
			cacheEgress = [{ prefix: 'Cache egress', lines: resp.result.cacheEgress ?? [] }]
			replica = [{ prefix: 'Replicas', lines: resp.result.replica ?? [] }]
			disk = [{ prefix: 'Disk', lines: resp.result.disk ?? [] }]
			storage = [{ prefix: 'Storage', lines: resp.result.staticStorage ?? [] }]
		} finally {
			if (id === requestID) loading = false
		}
	}

	// Persist the selected range in the URL so it survives reloads and is
	// shareable, then refetch. Mirrors the cache/WAF metrics pages.
	function selectRange() {
		const u = new URL(page.url.href)
		u.searchParams.set('range', filter.range)
		goto(u, { shallow: true, replace: true })
		fetchMetrics()
	}

	// Re-fetch whenever the active project changes. This component is reused
	// across project switches — same route, new `?project=` — so `onMount`
	// won't fire again. `fetchMetrics` reads `project` synchronously when
	// building the request, so the effect tracks it and re-runs on a project
	// switch; `range` is read untracked, so it doesn't double-fetch alongside
	// the Select's onchange. Bumping the request id on cleanup drops a response
	// that arrives after the project changed or this view unmounted.
	$effect(() => {
		fetchMetrics()
		return () => {
			requestID += 1
		}
	})
</script>

<div class="w-44 max-w-full">
	<Select bind:value={filter.range} options={rangeOptions} onchange={selectRange} />
</div>

{#if loading}
	<MetricsLoading />
{:else}
	<div class="grid gap-4 mt-4 lg:grid-cols-2">
		<Chart title="CPU (vCPU)" unit="count" series={cpu} range={filter.range} />
		<Chart title="Memory (bytes)" unit="bytes" series={memory} range={filter.range} />
		<Chart title="Egress (bytes)" unit="bytes" series={egress} range={filter.range} />
		<Chart title="Cache Egress (bytes)" unit="bytes" series={cacheEgress} range={filter.range} />
		<Chart title="Replicas" unit="count" series={replica} range={filter.range} />
		<Chart title="Disk (bytes)" unit="bytes" series={disk} range={filter.range} />
		<Chart title="Static Storage (bytes)" unit="bytes" series={storage} range={filter.range} />
	</div>
{/if}
