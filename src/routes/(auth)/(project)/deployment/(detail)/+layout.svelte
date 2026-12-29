<script lang="ts">
	import Header from '../_components/Header.svelte'
	import { page } from '$app/state'
	import { goto } from '$app/navigation'
	import { onMount } from 'svelte'
	import api from '#lib/api/index.ts'
	import type { LayoutData } from './$types'
	import type { Snippet } from 'svelte'

	const { data, children }: { data: LayoutData; children: Snippet } = $props()

	const project = $derived(data.project)
	const deployment = $derived(data.deployment)

	// A Static deployment runs no pods, so it has no logs or k8s events — hide
	// those tabs (the metrics tab stays but drops the pod-only charts).
	// Routes only make sense for the deployment types that can be the target
	// of a `deployment://` route — matches the filter in /route/create.
	// Auto-delete (TTL) deployments are excluded: routes cannot be set on them
	// (the deploy form says as much), so the tab would only lead to dead ends.
	// ttl: 0 = none, > 0 = expires after the duration, -1 = expired / pending deletion.
	const canHaveRoutes = $derived(
		(deployment.type === 'WebService' || deployment.type === 'Static') && deployment.ttl === 0
	)
	const tabs = $derived([
		{ label: 'Metrics', path: '/deployment/metrics' },
		{ label: 'Details', path: '/deployment/detail' },
		{ label: 'Revisions', path: '/deployment/revision' },
		...(canHaveRoutes ? [{ label: 'Routes', path: '/deployment/routes' }] : []),
		...(deployment.type === 'Static'
			? []
			: [
					{ label: 'Logs', path: '/deployment/logs' },
					{ label: 'Errors', path: '/deployment/errors' },
					{ label: 'Events', path: '/deployment/events' }
				])
	])

	function tabHref(path: string): string {
		return `${path}?project=${project}&location=${deployment.location}&name=${deployment.name}`
	}

	let lastReload = Date.now()

	onMount(() =>
		api.intervalInvalidate(async () => {
			if (deployment.status !== 'pending' && Date.now() - lastReload < 120000) {
				return
			}
			await api.invalidate('deployment.get')
			lastReload = Date.now()
		}, 4000)
	)
</script>

<div class="breadcrumb">
	<div class="breadcrumb-item">
		<a href={`/deployment?project=${project}`} class="link"><h6>Deployments</h6></a>
	</div>
	<div class="breadcrumb-item">
		<h6>{deployment.name}</h6>
	</div>
</div>

<br />

<Header {deployment} invalidate={() => api.invalidate('deployment.get')} />

<!-- grid-cols-1 (= `grid-template-columns: repeat(1, minmax(0, 1fr))`) lets
     wide children (Metrics chart cards, Logs/Events scan-line surfaces)
     shrink with the viewport. Without it, `grid-auto-columns: auto` would
     size the implicit column to the children's max-content and push the
     page past the viewport on narrow / iPhone-sized screens. -->
<div class="panel is-level-300 grid grid-cols-1 gap-6">
	<!-- Mobile (< lg): native dropdown — keeps the section content above the
	     fold on narrow viewports where 7 stacked or side-scrolling tabs would
	     dominate. Desktop (lg+): the underlined tab row.

	     The tab row uses `max-lg:hidden` (hide only below lg) rather than
	     `hidden lg:flex` (hide always, re-show at lg). Both render the same, but
	     the latter makes desktop visibility hinge on the `lg:flex` utility
	     winning over `hidden` — two equal-specificity utilities whose order
	     decides the outcome — and if that override ever fails to land (a stale or
	     partially-propagated CSS bundle mid-deploy, an extension stripping a
	     rule, …) the tab row AND this dropdown are both hidden at lg+, leaving
	     zero navigation (see #289). With `max-lg:hidden` desktop visibility comes
	     from the always-present `.tabs { display: flex }` base, with no override
	     to lose; the worst case is the row showing on mobile too — never the
	     reverse. -->
	<div class="select lg:hidden">
		<select
			aria-label="Section"
			value={page.url.pathname}
			onchange={(e) => goto(tabHref((e.currentTarget as HTMLSelectElement).value))}
		>
			{#each tabs as t (t.path)}
				<option value={t.path}>{t.label}</option>
			{/each}
		</select>
	</div>
	<div class="tabs is-variant-underline w-full max-lg:hidden">
		{#each tabs as t (t.path)}
			<a class={['tab-button', { 'is-active': page.url.pathname === t.path }]} href={tabHref(t.path)}>
				{t.label}
			</a>
		{/each}
	</div>

	{@render children?.()}
</div>
