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
	 * Daily per-deployment charts from project.metricsByDeployment. The samples
	 * already live on each deployment (30-day retention), so this view does not
	 * need a new collector or usage table. CPU and memory are a day's average
	 * summed across pods; egress and requests are daily totals.
	 */

	interface Props {
		project: string
	}

	const { project }: Props = $props()

	const rangeOptions = [
		{ value: '7d', label: '7 Days' },
		{ value: '30d', label: '30 Days' }
	]

	const requested = page.url.searchParams.get('range')
	const filter = $state({
		range: requested === '7d' || requested === '30d' ? requested : '30d'
	})

	let cpu = $state<MetricSeries[]>([])
	let memory = $state<MetricSeries[]>([])
	let egress = $state<MetricSeries[]>([])
	let requests = $state<MetricSeries[]>([])
	let storage = $state<MetricSeries[]>([])
	let loading = $state(true)
	let requestID = 0

	function seriesOf (lines: Api.UsageMetricsLine[] | null | undefined): MetricSeries[] {
		return (lines ?? []).map((line) => ({
			prefix: line.name,
			lines: [{ name: line.name, points: line.points ?? [] }]
		}))
	}

	async function fetchMetrics () {
		const id = ++requestID
		const range = untrack(() => filter.range)
		loading = true
		try {
			const resp: Api.Response<Api.ProjectMetricsByDeploymentResult> = await api.invoke(
				'project.metricsByDeployment',
				{ project, timeRange: range },
				fetch
			)
			if (id !== requestID || !resp.ok) return

			cpu = seriesOf(resp.result.cpuUsage)
			memory = seriesOf(resp.result.memory)
			egress = seriesOf(resp.result.egress)
			requests = seriesOf(resp.result.requests)
			storage = seriesOf(resp.result.staticStorage)
		} finally {
			if (id === requestID) loading = false
		}
	}

	function selectRange () {
		const u = new URL(page.url.href)
		u.searchParams.set('range', filter.range)
		goto(u, { shallow: true, replace: true })
		fetchMetrics()
	}

	// `fetchMetrics` reads `project` before the request, so this re-runs on a
	// project switch. The cleanup drops a response that lands after the switch
	// or after leaving this tab.
	$effect(() => {
		fetchMetrics()
		return () => {
			requestID += 1
		}
	})
</script>

<div class="w-44 max-w-full">
	<Select
		bind:value={filter.range}
		options={rangeOptions}
		onchange={selectRange} />
</div>

{#if loading}
	<MetricsLoading />
{:else}
	<div class="grid gap-4 mt-4 lg:grid-cols-2">
		<Chart title="CPU (vCPU)" unit="count" series={cpu} range={filter.range} />
		<Chart title="Memory (bytes)" unit="bytes" series={memory} range={filter.range} />
		<Chart title="Egress (bytes)" unit="bytes" series={egress} range={filter.range} />
		<Chart title="Requests" unit="count" series={requests} range={filter.range} />
		<Chart title="Static Storage (bytes)" unit="bytes" series={storage} range={filter.range} />
	</div>
{/if}
