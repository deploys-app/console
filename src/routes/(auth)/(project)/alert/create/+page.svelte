<script lang="ts">
	import { onMount, untrack } from 'svelte'
	import { goto } from '$app/navigation'
	import type { PageData } from './$types'
	import * as modal from '#lib/modal/index.ts'
	import api from '#lib/api/index.ts'
	import Select from '#lib/components/Select.svelte'
	import GuardedButton from '#lib/components/GuardedButton.svelte'
	import { ALERT_CUSTOM_METRICS, ALERT_METRICS, ALERT_OPS, alertMetricLabel } from '#lib/alert.ts'

	const { data }: { data: PageData } = $props()

	const project = $derived(data.project)
	const locations = $derived(data.locations)
	const alert = $derived(data.alert)
	const isEdit = $derived(!!data.alert)
	const hasChannels = $derived(data.hasChannels)
	const metricSources = $derived(data.metricSources)

	const opOptions = ALERT_OPS

	const form = $state(
		untrack(() => ({
			name: alert?.name ?? '',
			kind: (alert?.target.kind === 'custom' ? 'custom' : 'deployment') as 'deployment' | 'custom',
			location: alert?.target.location ?? '',
			deployment: alert?.target.deployment ?? '',
			source: alert?.target.source ?? '',
			series: alert?.target.series ?? '',
			metric: alert?.condition.metric ?? 'cpu',
			op: alert?.condition.op ?? '>=',
			threshold: alert?.condition.threshold ?? 90,
			forMinutes: alert?.condition.forMinutes ?? 10,
			renotify: (alert?.renotifyMinutes ?? 0) > 0,
			renotifyMinutes: alert?.renotifyMinutes && alert.renotifyMinutes > 0 ? alert.renotifyMinutes : 60,
			disabled: alert?.disabled ?? false
		}))
	)

	const metricOptions = $derived(
		(form.kind === 'custom' ? ALERT_CUSTOM_METRICS : ALERT_METRICS).map((m) => ({ value: m.value, label: m.label }))
	)

	const metricUnit = $derived(
		(() => {
			if (form.metric === 'cpu' || form.metric === 'memory') return '%'
			if (form.metric === 'egress') return 'bytes/min'
			if (form.metric === 'value') return 'value'
			if (form.metric === 'rate') return 'per min'
			return 'req/min'
		})()
	)

	let deployments = $state<{ name: string; paused: boolean }[]>([])
	// Stay false until deployment.list settles so an edit of a still-valid
	// target doesn't flash "Not found" while the picker is empty.
	let deploymentsLoaded = $state(false)

	// The paired deployment picker: location narrows the deployment list, mirroring
	// the route create form. Paused deployments stay selectable (a rule can be
	// wired up ahead of a resume) but are flagged.
	//
	// On edit, the configured deployment may no longer exist (deleted/renamed) —
	// keep it selectable and flagged rather than silently clearing the field, so
	// saving the form without touching this field doesn't accidentally repoint the
	// rule. Matches the "nodata" story in the SPEC: a missing target is a valid
	// (if unhealthy) state, not an error.
	const deploymentOptions = $derived([
		...(form.deployment && deploymentsLoaded && !deployments.some((d) => d.name === form.deployment)
			? [
					{
						value: form.deployment,
						label: form.deployment,
						dot: 'negative' as const,
						badge: 'Not found',
						badgeTone: 'negative' as const
					}
				]
			: []),
		...deployments.map((d) => ({
			value: d.name,
			label: d.name,
			dot: (d.paused ? 'warning' : 'positive') as 'warning' | 'positive',
			badge: d.paused ? 'Paused' : undefined,
			badgeTone: 'warning' as const
		}))
	])

	let seriesItems = $state<Api.MetricSourceSeriesItem[]>([])
	let seriesLoaded = $state(false)

	const sourceOptions = $derived([
		...(form.source && !metricSources.some((s) => s.name === form.source)
			? [
					{
						value: form.source,
						label: form.source,
						dot: 'negative' as const,
						badge: 'Not found',
						badgeTone: 'negative' as const
					}
				]
			: []),
		...metricSources.map((s) => ({
			value: s.name,
			label: s.name
		}))
	])

	const seriesOptions = $derived([
		...(form.series && seriesLoaded && !seriesItems.some((s) => s.series === form.series)
			? [
					{
						value: form.series,
						label: form.series,
						dot: 'negative' as const,
						badge: 'Not found',
						badgeTone: 'negative' as const
					}
				]
			: []),
		...seriesItems.map((s) => ({
			value: s.series,
			label: s.series
		}))
	])

	async function fetchDeployments() {
		deployments = []
		deploymentsLoaded = false

		const resp = await api.invoke<Api.List<Api.DeploymentListItem>>('deployment.list', { project }, fetch)
		if (!resp.ok) {
			modal.error({ error: resp.error })
			deploymentsLoaded = true
			return
		}
		const list = resp.result?.items ?? []
		deployments = list
			.filter((x) => x.location === form.location)
			.filter((x) => x.ttl === 0)
			.map((x) => ({ name: x.name, paused: x.action === 'pause' }))
		deploymentsLoaded = true
	}

	function onLocationChange() {
		form.deployment = ''
		fetchDeployments()
	}

	async function fetchSeries() {
		seriesItems = []
		seriesLoaded = false
		if (!form.source) {
			seriesLoaded = true
			return
		}
		const resp = await api.invoke<Api.MetricSourceSeriesResult>(
			'metricSource.series',
			{
				project,
				name: form.source
			},
			fetch
		)
		if (!resp.ok) {
			modal.error({ error: resp.error })
			seriesLoaded = true
			return
		}
		seriesItems = resp.result?.items ?? []
		seriesLoaded = true
	}

	function onSourceChange() {
		form.series = ''
		fetchSeries()
	}

	function setKind(kind: 'deployment' | 'custom') {
		if (form.kind === kind) return
		form.kind = kind
		if (kind === 'custom') {
			if (form.metric !== 'value' && form.metric !== 'rate') {
				form.metric = 'value'
				form.threshold = 10
				prevMetric = 'value'
			}
			if (form.source) fetchSeries()
		} else {
			if (form.metric === 'value' || form.metric === 'rate') {
				form.metric = 'cpu'
				form.threshold = 90
				prevMetric = 'cpu'
			}
			if (form.location) fetchDeployments()
		}
	}

	// Threshold units change with the metric (percent vs req/min vs bytes/min).
	// Keep the number when the unit stays the same (cpu ↔ memory); otherwise
	// replace it with a unit-appropriate default so switching cpu→egress
	// doesn't silently create a 90 bytes/min rule.
	function defaultThreshold(metric: string): number {
		if (metric === 'cpu' || metric === 'memory') return 90
		if (metric === 'egress') return 10 * 1024 * 1024
		if (metric === 'value' || metric === 'rate') return 10
		return 100
	}

	function metricUnitKind(metric: string): 'percent' | 'bytes' | 'count' | 'value' | 'rate' {
		if (metric === 'cpu' || metric === 'memory') return 'percent'
		if (metric === 'egress') return 'bytes'
		if (metric === 'value') return 'value'
		if (metric === 'rate') return 'rate'
		return 'count'
	}

	let prevMetric: string = form.metric
	function onMetricChange(metric: string | number) {
		const next = String(metric)
		if (metricUnitKind(next) !== metricUnitKind(prevMetric)) {
			form.threshold = defaultThreshold(next)
		}
		prevMetric = next
	}

	onMount(() => {
		if (form.kind === 'deployment' && form.location) fetchDeployments()
		if (form.kind === 'custom' && form.source) fetchSeries()
	})

	let saving = $state(false)

	async function save(e: SubmitEvent) {
		e.preventDefault()
		if (saving) return

		saving = true
		try {
			const fn = isEdit ? 'alert.update' : 'alert.create'
			const target =
				form.kind === 'custom'
					? { kind: 'custom' as const, source: form.source, series: form.series }
					: { location: form.location, deployment: form.deployment }
			const args = {
				project,
				name: form.name,
				target,
				condition: {
					metric: form.metric,
					op: form.op,
					threshold: Number(form.threshold),
					forMinutes: Number(form.forMinutes)
				},
				renotifyMinutes: form.renotify ? Number(form.renotifyMinutes) : 0,
				disabled: form.disabled
			}

			const resp = await api.invoke(fn, args, fetch)
			if (!resp.ok) {
				modal.error({ error: resp.error })
				return
			}
			await goto(`/alert/detail?project=${project}&name=${encodeURIComponent(form.name)}`)
		} finally {
			saving = false
		}
	}

	function cancel() {
		goto(`/alert?project=${project}`)
	}
</script>

<div class="breadcrumb">
	<div class="breadcrumb-item">
		<a href={`/alert?project=${project}`} class="link"><h6>Alerts</h6></a>
	</div>
	{#if isEdit && alert}
		<div class="breadcrumb-item">
			<a href={`/alert/detail?project=${project}&name=${encodeURIComponent(alert.name)}`} class="link"
				><h6>{alert.name}</h6></a
			>
		</div>
		<div class="breadcrumb-item"><h6>Edit</h6></div>
	{:else}
		<div class="breadcrumb-item"><h6>Create</h6></div>
	{/if}
</div>

<br />

<div class="page-head">
	<div>
		<h4><strong>{isEdit ? 'Edit alert rule' : 'Create alert rule'}</strong></h4>
		<p class="page-sub">Notify when a deployment or custom metric crosses a threshold for a sustained period.</p>
	</div>
</div>

<div class="panel is-level-300 grid gap-4">
	<form class="grid gap-4 w-full" onsubmit={save}>
		<div class="field">
			<label for="input-name">Name</label>
			<div class="input">
				<input id="input-name" placeholder="web-cpu-high" bind:value={form.name} required readonly={isEdit} />
			</div>
		</div>

		<br />
		<hr />
		<br />

		<h6><strong>Target</strong></h6>

		<div class="tabs is-variant-underline" role="tablist" aria-label="Target kind">
			<button
				type="button"
				class={['tab-button', { 'is-active': form.kind === 'deployment' }]}
				role="tab"
				aria-selected={form.kind === 'deployment'}
				onclick={() => setKind('deployment')}
			>
				Deployment
			</button>
			<button
				type="button"
				class={['tab-button', { 'is-active': form.kind === 'custom' }]}
				role="tab"
				aria-selected={form.kind === 'custom'}
				onclick={() => setKind('custom')}
			>
				Custom
			</button>
		</div>

		{#if form.kind === 'custom'}
			<div class="grid gap-4 sm:grid-cols-2">
				<div class="field">
					<label for="input-source">Source</label>
					<Select
						id="input-source"
						bind:value={form.source}
						onchange={onSourceChange}
						required
						placeholder="Select source"
						options={sourceOptions}
					/>
				</div>
				{#if form.source}
					<div class="field">
						<label for="input-series">Series</label>
						<Select
							id="input-series"
							bind:value={form.series}
							required
							placeholder="Select series"
							options={seriesOptions}
						/>
					</div>
				{/if}
			</div>
		{:else}
			<div class="grid gap-4 sm:grid-cols-2">
				<div class="field">
					<label for="input-location">Location</label>
					<Select
						id="input-location"
						bind:value={form.location}
						onchange={onLocationChange}
						required
						placeholder="Select Location"
						options={locations.map((it) => ({ value: it.id, label: it.id }))}
					/>
				</div>
				{#if form.location}
					<div class="field">
						<label for="input-deployment">Deployment</label>
						<Select
							id="input-deployment"
							bind:value={form.deployment}
							required
							placeholder="Select Deployment"
							options={deploymentOptions}
						/>
					</div>
				{/if}
			</div>
		{/if}

		<br />
		<hr />
		<br />

		<h6><strong>Condition</strong></h6>

		<div class="field">
			<label for="input-metric">Metric</label>
			<Select id="input-metric" bind:value={form.metric} onchange={onMetricChange} options={metricOptions} />
		</div>

		<div class="grid gap-4 sm:grid-cols-3">
			<div class="field">
				<label for="input-op">Comparison</label>
				<Select id="input-op" bind:value={form.op} options={opOptions} />
			</div>
			<div class="field">
				<label for="input-threshold">Threshold ({metricUnit})</label>
				<div class="input">
					<input
						id="input-threshold"
						type="number"
						min="0"
						max={form.metric === 'cpu' || form.metric === 'memory' ? 1000 : undefined}
						step="any"
						bind:value={form.threshold}
						required
					/>
				</div>
			</div>
			<div class="field">
				<label for="input-for-minutes">For (minutes)</label>
				<div class="input">
					<input id="input-for-minutes" type="number" min="1" max="60" bind:value={form.forMinutes} required />
				</div>
			</div>
		</div>
		<p class="text-content/50 text-sm">
			Fires when <strong>{alertMetricLabel(form.metric)}</strong> stays {form.op} the threshold for the full window — a single
			missed minute of data doesn't reset the clock.
		</p>

		<br />
		<hr />
		<br />

		<h6><strong>Notification</strong></h6>

		<label class="checkbox">
			<input type="checkbox" bind:checked={form.renotify} />
			Notify again while still firing
		</label>

		{#if form.renotify}
			<div class="field sm:w-64">
				<label for="input-renotify-minutes">Every (minutes)</label>
				<div class="input">
					<input
						id="input-renotify-minutes"
						type="number"
						min="10"
						max="1440"
						bind:value={form.renotifyMinutes}
						required
					/>
				</div>
			</div>
		{/if}

		<p class="text-content/60 text-sm">
			<i class="fa-solid fa-circle-info"></i>
			Delivery uses your project's <a class="link" href={`/notification?project=${project}`}>notification channels</a>.
			{#if !hasChannels}
				<br />
				<span class="text-warning">
					<i class="fa-solid fa-triangle-exclamation"></i>
					No notification channels exist yet — this rule will evaluate but reach nobody until you add one.
				</span>
			{/if}
		</p>

		<br />
		<hr />
		<br />

		<label class="checkbox">
			<input type="checkbox" bind:checked={form.disabled} />
			Disabled (do not evaluate until re-enabled)
		</label>

		<hr />

		<div class="flex gap-3">
			<GuardedButton permission={isEdit ? 'alert.update' : 'alert.create'} type="submit" loading={saving}>
				{isEdit ? 'Save' : 'Create'}
			</GuardedButton>
			<button type="button" class="button is-variant-secondary" onclick={cancel}>Cancel</button>
		</div>
	</form>
</div>
