<script lang="ts">
	import type { PageData } from './$types'
	import { untrack } from 'svelte'
	import { SvelteURLSearchParams } from 'svelte/reactivity'
	import { goto } from '$app/navigation'
	import { DatePicker } from '@svelte-plugins/datepicker'
	import dayjs from 'dayjs'
	import api from '#lib/api/index.ts'
	import NoDataRow from '#lib/components/NoDataRow.svelte'
	import ErrorRow from '#lib/components/ErrorRow.svelte'
	import OutcomeBadge from '#lib/components/OutcomeBadge.svelte'
	import ChannelBadge from '#lib/components/ChannelBadge.svelte'
	import Select from '#lib/components/Select.svelte'
	import * as format from '#lib/format/index.ts'

	// Must match the LIMIT used by +page.js so a "full" first page implies more
	// rows are available on the server.
	const PAGE_SIZE = 50

	const { data }: { data: PageData } = $props()

	const project = $derived(data.project)
	const error = $derived(data.error)

	const RESOURCE_TYPES = [
		{ value: 'deployment', label: 'Deployment' },
		{ value: 'disk', label: 'Disk' },
		{ value: 'domain', label: 'Domain' },
		{ value: 'envGroup', label: 'Env Group' },
		{ value: 'pullSecret', label: 'Pull Secret' },
		{ value: 'role', label: 'Role' },
		{ value: 'serviceAccount', label: 'Service Account' }
	]

	const CHANNELS = [
		{ value: 'api', label: 'API' },
		{ value: 'console', label: 'Console' },
		{ value: 'cli', label: 'CLI' },
		{ value: 'mcp', label: 'MCP' }
	]

	function parseDate(v: string): Date | null {
		if (!v) return null
		const d = new Date(v)
		return isNaN(d.getTime()) ? null : d
	}

	const form = $state(
		untrack(() => ({
			resourceType: data.filters.resourceType,
			actor: data.filters.actor,
			channel: data.filters.channel,
			outcome: data.filters.outcome,
			startDate: parseDate(data.filters.after),
			endDate: parseDate(data.filters.before)
		}))
	)

	let isDatePickerOpen = $state(false)
	let applying = $state(false)

	// Infinite-scroll state. `data.items` from the loader is just the first
	// page; we mirror it locally so we can append on scroll, and re-sync it
	// whenever the loader runs again (filter / project change).
	let items = $state<Api.AuditLogItem[]>([])
	let hasMore = $state(false)
	let loadingMore = $state(false)
	let loadMoreError = $state('')
	// Cursor for the next page: the `createdAt` of the oldest item currently
	// loaded. We pass it as `before` on the next request. The backend uses a
	// strict less-than, so the boundary item is not duplicated. Two rows with
	// the same microsecond timestamp could be missed, which is acceptable for
	// audit logs (very low chance of collision).
	let cursor = $state('')
	// Token bumped on every re-sync so an in-flight loadMore from the previous
	// filter can be discarded.
	let loadToken = 0

	$effect(() => {
		// Depending on `data.items` causes this to re-run on every loader update
		// (URL/filter change).
		const fresh = data.items
		loadToken += 1
		items = fresh
		hasMore = fresh.length >= PAGE_SIZE
		cursor = fresh.length ? fresh[fresh.length - 1].createdAt : ''
		loadMoreError = ''
		loadingMore = false
	})

	let sentinel = $state<HTMLElement | null>(null)
	$effect(() => {
		if (!sentinel) return
		const io = new IntersectionObserver(
			(entries) => {
				if (entries[0].isIntersecting) loadMore()
			},
			{ rootMargin: '300px' }
		)
		io.observe(sentinel)
		return () => io.disconnect()
	})

	function toRFC3339(v: string): string | undefined {
		if (!v) return undefined
		const d = new Date(v)
		if (isNaN(d.getTime())) return undefined
		return d.toISOString()
	}

	async function loadMore() {
		if (loadingMore || !hasMore || !cursor) return
		const token = loadToken
		loadingMore = true
		loadMoreError = ''
		try {
			const res = await api.invoke<Api.List<Api.AuditLogItem>>(
				'auditLog.list',
				{
					project,
					resourceType: data.filters.resourceType,
					actor: data.filters.actor,
					channel: data.filters.channel,
					outcome: data.filters.outcome,
					after: toRFC3339(data.filters.after),
					before: cursor,
					limit: PAGE_SIZE
				},
				fetch
			)
			if (token !== loadToken) return // filters changed; discard
			if (res.error) {
				loadMoreError = res.error.message || 'Failed to load more'
				return
			}
			const next = res.result?.items ?? []
			items = [...items, ...next]
			hasMore = next.length >= PAGE_SIZE
			if (next.length > 0) {
				cursor = next[next.length - 1].createdAt
			}
		} catch (e) {
			if (token === loadToken) {
				loadMoreError = e instanceof Error ? e.message : 'Failed to load more'
			}
		} finally {
			if (token === loadToken) loadingMore = false
		}
	}

	const dateRangeLabel = $derived.by(() => {
		const s = form.startDate ? dayjs(form.startDate).format('YYYY-MM-DD') : ''
		const e = form.endDate ? dayjs(form.endDate).format('YYYY-MM-DD') : ''
		if (!s && !e) return ''
		return `${s || '…'}  →  ${e || '…'}`
	})

	function toggleDatePicker() {
		isDatePickerOpen = !isDatePickerOpen
	}

	function clearDateRange(e: Event) {
		e.stopPropagation()
		form.startDate = null
		form.endDate = null
	}

	async function apply(e: SubmitEvent) {
		e.preventDefault()
		if (applying) return
		applying = true
		try {
			const q = new SvelteURLSearchParams()
			q.set('project', project)
			if (form.resourceType) q.set('resourceType', form.resourceType)
			if (form.actor) q.set('actor', form.actor)
			if (form.channel) q.set('channel', form.channel)
			if (form.outcome) q.set('outcome', form.outcome)
			if (form.startDate) q.set('after', new Date(form.startDate).toISOString())
			if (form.endDate) q.set('before', new Date(form.endDate).toISOString())
			await goto(`/audit-log?${q.toString()}`, { reset: false })
			// `reset: false` keeps focus on the filters but also the scroll position.
			scrollTo(0, 0)
		} finally {
			applying = false
		}
	}

	async function reset() {
		if (applying) return
		applying = true
		try {
			form.resourceType = ''
			form.actor = ''
			form.channel = ''
			form.outcome = ''
			form.startDate = null
			form.endDate = null
			await goto(`/audit-log?project=${project}`, { reset: false })
			// `reset: false` keeps focus on the filters but also the scroll position.
			scrollTo(0, 0)
		} finally {
			applying = false
		}
	}
</script>

<div class="page-head">
	<div>
		<h4><strong>Audit Logs</strong></h4>
		<p class="page-sub">
			{items.length}
			{items.length === 1 ? 'event' : 'events'}{hasMore ? '+' : ''}
		</p>
	</div>
</div>
<div class="panel is-level-300">
	<form onsubmit={apply}>
		<div class="filter-row">
			<div class="field">
				<label class="label" for="filter-resource-type">Resource type</label>
				<Select
					id="filter-resource-type"
					bind:value={form.resourceType}
					options={[{ value: '', label: 'All' }, ...RESOURCE_TYPES.map((t) => ({ value: t.value, label: t.label }))]}
				/>
			</div>
			<div class="field">
				<label class="label" for="filter-outcome">Outcome</label>
				<Select
					id="filter-outcome"
					bind:value={form.outcome}
					options={[
						{ value: '', label: 'All' },
						{ value: 'success', label: 'Success' },
						{ value: 'failure', label: 'Failure' }
					]}
				/>
			</div>
			<div class="field">
				<span class="label">Date range</span>
				<DatePicker
					theme="audit-log-dp"
					bind:isOpen={isDatePickerOpen}
					bind:startDate={form.startDate}
					bind:endDate={form.endDate}
					isRange
					isMultipane
					showPresets
					align="right"
					includeFont={false}
				>
					<button type="button" class="date-range-trigger" onclick={toggleDatePicker}>
						<i class="fa-regular fa-calendar icon-cal"></i>
						{#if dateRangeLabel}
							<span class="value">{dateRangeLabel}</span>
							<span
								class="icon-clear"
								role="button"
								tabindex="-1"
								aria-label="Clear date range"
								onclick={clearDateRange}
								onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && clearDateRange(e)}
							>
								<i class="fa-solid fa-xmark"></i>
							</span>
						{:else}
							<span class="placeholder value">Any time</span>
						{/if}
					</button>
				</DatePicker>
			</div>
			<div class="field">
				<label class="label" for="filter-channel">Channel</label>
				<Select id="filter-channel" bind:value={form.channel} options={[{ value: '', label: 'All' }, ...CHANNELS]} />
			</div>
		</div>
		<div class="actor-row">
			<div class="field">
				<label class="label" for="filter-actor">Actor</label>
				<div class="input">
					<input id="filter-actor" type="text" placeholder="email or service account" bind:value={form.actor} />
				</div>
			</div>
		</div>

		<div class="filter-actions">
			<button type="button" class="button is-variant-secondary" onclick={reset} disabled={applying}>Reset</button>
			<button type="submit" class={['button', { 'is-loading': applying }]}>Apply</button>
		</div>
	</form>

	<div class="table-container mt-4">
		<table class="table is-variant-compact">
			<thead>
				<tr>
					<th>Time</th>
					<th>Outcome</th>
					<th>Actor</th>
					<th>Channel</th>
					<th>Action</th>
					<th>Resource</th>
					<th>Detail</th>
				</tr>
			</thead>
			<tbody>
				{#each items as it (it.id)}
					<tr>
						<td>{format.datetime(it.createdAt)}</td>
						<td><OutcomeBadge outcome={it.outcome} /></td>
						<td>
							{it.actor.email}
							{#if it.actor.type === 'ServiceAccount'}
								<span class="actor-tag">service account</span>
							{/if}
							{#if it.actor.label}
								<span class="agent-tag" title="agent session (scoped token)">
									<i class="fa-solid fa-robot"></i>{it.actor.label}
								</span>
							{/if}
						</td>
						<td><ChannelBadge channel={it.channel} /></td>
						<td><span class="action-cell">{it.action}</span></td>
						<td>
							{#if it.resource.type}
								<strong>{it.resource.type}</strong>
								{#if it.resource.name}
									<span class="resource-name">/ {it.resource.name}</span>
								{/if}
								{#if it.resource.locationId}
									<span class="resource-location">@ {it.resource.locationId}</span>
								{/if}
							{/if}
						</td>
						<td>
							{#if it.detail}
								<span class="detail-text">{it.detail}</span>
							{/if}
						</td>
					</tr>
				{/each}
				<NoDataRow span={7} list={items} {error} />
				<ErrorRow span={7} {error} />
				{#if hasMore || loadingMore || loadMoreError}
					<tr class="loadmore-row">
						<td colspan="7">
							<div bind:this={sentinel} class="loadmore-sentinel">
								{#if loadingMore}
									<i class="fa-solid fa-circle-notch fa-spin"></i>
									<span>Loading more…</span>
								{:else if loadMoreError}
									<span class="loadmore-error">{loadMoreError}</span>
									<button type="button" class="button is-variant-tertiary is-size-small" onclick={loadMore}
										>Retry</button
									>
								{/if}
							</div>
						</td>
					</tr>
				{/if}
			</tbody>
		</table>
	</div>
</div>

<style>
	.filter-row {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 1rem;
	}

	@media (max-width: 768px) {
		.filter-row {
			grid-template-columns: 1fr;
		}
	}

	.actor-row {
		margin-top: 1rem;
	}

	.filter-actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-top: 1rem;
	}

	.date-range-trigger {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		width: 100%;
		min-height: var(--form-element-height, 2.25rem);
		padding: 0 0.625rem;
		border: 1px solid hsl(var(--hsl-content) / 0.15);
		border-radius: var(--form-element-border-radius, 0.25rem);
		background: transparent;
		color: hsl(var(--hsl-content));
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition:
			border-color 0.16s ease-in-out,
			box-shadow 0.16s ease-in-out;
	}

	.date-range-trigger:hover {
		border-color: hsl(var(--hsl-content) / 0.25);
	}

	.date-range-trigger:focus-visible {
		outline: none;
		border-color: hsl(var(--hsl-primary));
		box-shadow: 0 0 0 0.175rem hsl(var(--hsl-primary) / 0.3);
	}

	.date-range-trigger .placeholder {
		color: hsl(var(--hsl-content) / 0.5);
	}

	.date-range-trigger .value {
		flex: 1;
	}

	.date-range-trigger .icon-clear {
		display: inline-flex;
		padding: 0.2rem;
		border-radius: 4px;
		color: hsl(var(--hsl-content) / 0.6);
		background: transparent;
		border: 0;
		cursor: pointer;
	}

	.date-range-trigger .icon-clear:hover {
		color: hsl(var(--hsl-content));
		background: hsl(var(--hsl-content) / 0.08);
	}

	.date-range-trigger .icon-cal {
		color: hsl(var(--hsl-content) / 0.5);
	}

	:global(.datepicker[data-picker-theme='audit-log-dp']) {
		--range-tint: hsl(var(--hsl-primary) / 0.22);

		--datepicker-container-background: hsl(var(--hsl-base-200));
		--datepicker-container-border: 1px solid hsl(var(--hsl-content) / 0.2);
		--datepicker-color: hsl(var(--hsl-content));
		--datepicker-border-color: hsl(var(--hsl-content) / 0.15);
		--datepicker-state-active: hsl(var(--hsl-primary));
		--datepicker-state-hover: hsl(var(--hsl-content) / 0.1);

		--datepicker-calendar-header-color: hsl(var(--hsl-content));
		--datepicker-calendar-header-text-color: hsl(var(--hsl-content));
		--datepicker-calendar-header-month-nav-color: hsl(var(--hsl-content));
		--datepicker-calendar-header-month-nav-background-hover: hsl(var(--hsl-content) / 0.1);
		--datepicker-calendar-header-month-nav-icon-next-filter: invert(1);
		--datepicker-calendar-header-month-nav-icon-prev-filter: invert(1);
		--datepicker-calendar-header-year-nav-icon-next-filter: invert(1);
		--datepicker-calendar-header-year-nav-icon-prev-filter: invert(1);

		--datepicker-calendar-dow-color: hsl(var(--hsl-content) / 0.65);
		--datepicker-calendar-day-color: hsl(var(--hsl-content));
		--datepicker-calendar-day-color-hover: hsl(var(--hsl-content));
		--datepicker-calendar-day-background-hover: hsl(var(--hsl-content) / 0.1);
		--datepicker-calendar-day-color-disabled: hsl(var(--hsl-content) / 0.35);
		--datepicker-calendar-day-other-color: hsl(var(--hsl-content) / 0.35);

		--datepicker-calendar-today-border: 1px solid hsl(var(--hsl-primary));
		--datepicker-calendar-today-background: transparent;

		--datepicker-calendar-range-color: hsl(var(--hsl-content));
		--datepicker-calendar-range-background: var(--range-tint);
		--datepicker-calendar-range-background-disabled: var(--range-tint);

		--datepicker-calendar-range-included-background: var(--range-tint);
		--datepicker-calendar-range-included-color: hsl(var(--hsl-content));
		--datepicker-calendar-range-included-box-shadow: inset 20px 0 0 var(--range-tint);

		--datepicker-calendar-range-start-box-shadow: inset -20px 0 0 var(--range-tint);
		--datepicker-calendar-range-end-box-shadow: inset 20px 0 0 var(--range-tint);
		--datepicker-calendar-range-start-box-shadow-selected: inset -20px 0 0 var(--range-tint);
		--datepicker-calendar-range-end-box-shadow-selected: inset 20px 0 0 var(--range-tint);

		--datepicker-calendar-range-selected-background: hsl(var(--hsl-primary));
		--datepicker-calendar-range-selected-color: hsl(var(--hsl-primary-content));
		--datepicker-calendar-range-start-end-background: var(--range-tint);
		--datepicker-calendar-range-start-end-color: hsl(var(--hsl-content));

		--datepicker-calendar-split-border: 1px solid hsl(var(--hsl-content) / 0.12);

		--datepicker-presets-border: 1px solid hsl(var(--hsl-content) / 0.12);
		--datepicker-presets-button-color: hsl(var(--hsl-content));
		--datepicker-presets-button-color-hover: hsl(var(--hsl-content));
		--datepicker-presets-button-color-focus: hsl(var(--hsl-content));
		--datepicker-presets-button-color-active: hsl(var(--hsl-primary-content));
		--datepicker-presets-button-background: transparent;
		--datepicker-presets-button-background-hover: hsl(var(--hsl-content) / 0.1);
		--datepicker-presets-button-background-active: hsl(var(--hsl-primary));
	}

	.action-cell {
		font-family: var(--font-family-mono, ui-monospace, monospace);
		font-size: 0.8125rem;
		color: hsl(var(--hsl-content) / 0.85);
	}

	.resource-name {
		color: hsl(var(--hsl-content) / 0.65);
	}

	.resource-location {
		color: hsl(var(--hsl-content) / 0.55);
		font-size: 0.8125rem;
		margin-left: 0.25rem;
	}

	.detail-text {
		color: hsl(var(--hsl-content) / 0.75);
	}

	.actor-tag {
		display: inline-block;
		margin-left: 0.25rem;
		padding: 0.05rem 0.4rem;
		border-radius: 4px;
		font-size: 0.75rem;
		background: hsl(var(--hsl-content) / 0.08);
		color: hsl(var(--hsl-content) / 0.7);
		vertical-align: middle;
	}

	.agent-tag {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		margin-left: 0.25rem;
		padding: 0.05rem 0.4rem;
		border-radius: 4px;
		font-size: 0.75rem;
		font-family: var(--font-family-mono, ui-monospace, monospace);
		background: hsl(var(--hsl-primary) / 0.12);
		color: hsl(var(--hsl-primary));
		vertical-align: middle;
	}
	.agent-tag i {
		font-size: 0.62rem;
		opacity: 0.8;
	}

	.loadmore-row > td {
		padding: 0;
	}

	.loadmore-sentinel {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		padding: 1rem 0.75rem;
		color: hsl(var(--hsl-content) / 0.6);
		font-size: 0.875rem;
	}

	.loadmore-error {
		color: hsl(var(--hsl-negative));
	}
</style>
