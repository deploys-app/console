<script lang="ts">
	import DeploymentStatusIcon from '#lib/components/DeploymentStatusIcon.svelte'
	import DeploymentPodErrors from '#lib/deployment/DeploymentPodErrors.svelte'
	import { page } from '$app/state'
	import api from '#lib/api/index.ts'
	import * as modal from '#lib/modal/index.ts'
	import * as format from '#lib/format/index.ts'
	import { denyTooltip, getPermissionContext } from '#lib/permission.ts'
	import { registerPageActions, type PageAction } from '#lib/pageactions/store.svelte.ts'

	interface Props {
		deployment: Api.Deployment
		invalidate: () => void
	}

	const { deployment, invalidate }: Props = $props()

	const project = $derived(page.data.project)

	const { can } = getPermissionContext()

	// Static deployments serve a release from the edge and have no container/pods.
	// The console deploy form is container-image only (a static revision needs a
	// site:// release reference from the publish/GitHub-action path), and the
	// apiserver rejects pause/resume for static — so hide all three actions.
	const isStatic = $derived(deployment.type === 'Static')

	const canPause = $derived(!isStatic && deployment.status === 'success' && deployment.action === 'deploy')
	const canResume = $derived(!isStatic && deployment.status === 'success' && deployment.action === 'pause')
	// Restart re-rolls the current revision (recreating the pods). Only meaningful
	// for a live deployment that keeps standing pods — so, unlike pause, it also
	// excludes CronJob (no standing pods; it spawns Jobs on a schedule). The
	// apiserver rejects static, cronjob, paused, and mid-deploy.
	const canRestart = $derived(canPause && deployment.type !== 'CronJob')

	const statusTone = $derived(
		deployment.status === 'success' && deployment.action === 'pause'
			? 'warn'
			: deployment.status === 'success'
				? 'positive'
				: deployment.status === 'pending'
					? 'warn'
					: 'negative'
	)

	const statusLabel = $derived.by(() => {
		if (deployment.action === 'pause') return 'Paused'
		if (deployment.action === 'delete') return 'Deleting'
		if (deployment.status === 'pending') return 'Pending'
		if (deployment.status === 'error') return 'Error'
		if (deployment.status === 'cancelled') return 'Cancelled'
		return 'Success'
	})

	// The DeploymentStatusIcon next to the name already carries the visual
	// signal for a healthy running deployment. Only surface the status pill
	// in the meta row when it tells you something the icon can't (paused,
	// deleting, pending, error). Keeps the common running case clean.
	const showStatusPill = $derived(deployment.action !== 'deploy' || deployment.status !== 'success')

	function pause() {
		modal.confirm({
			title: `Pause ${deployment.name} in ${deployment.location}?`,
			yes: 'Pause',
			callback: async () => {
				const resp = await api.invoke(
					'deployment.pause',
					{
						project: deployment.project,
						location: deployment.location,
						name: deployment.name
					},
					fetch
				)
				if (!resp.ok) {
					modal.error({ error: resp.error })
					return
				}
				invalidate?.()
			}
		})
	}

	function restart() {
		modal.confirm({
			title: `Restart ${deployment.name} in ${deployment.location}? This recreates the pods.`,
			yes: 'Restart',
			callback: async () => {
				const resp = await api.invoke(
					'deployment.restart',
					{
						project: deployment.project,
						location: deployment.location,
						name: deployment.name
					},
					fetch
				)
				if (!resp.ok) {
					modal.error({ error: resp.error })
					return
				}
				invalidate?.()
			}
		})
	}

	function resume() {
		modal.confirm({
			title: `Resume ${deployment.name} in ${deployment.location}?`,
			yes: 'Resume',
			callback: async () => {
				const resp = await api.invoke(
					'deployment.resume',
					{
						project: deployment.project,
						location: deployment.location,
						name: deployment.name
					},
					fetch
				)
				if (!resp.ok) {
					modal.error({ error: resp.error })
					return
				}
				invalidate?.()
			}
		})
	}

	// Mirror the masthead's action buttons into the global command palette so the
	// deployment is operable keyboard-only. Same state + permission gating as the
	// buttons above, reusing their exact handlers — never surface the dangerous
	// actions (Delete/Rollback). Re-runs when the gates change; the returned
	// cleanup clears the actions when navigating away from the detail page.
	$effect(() => {
		if (!can('deployment.deploy')) return
		const actions: PageAction[] = []
		if (!isStatic) {
			actions.push({
				id: 'deployment.deploy',
				label: 'Deploy New Revision',
				icon: 'fa-rocket',
				keywords: 'new revision release update',
				href: `/deployment/deploy?project=${project}&location=${deployment.location}&name=${deployment.name}`
			})
		}
		if (canPause) actions.push({ id: 'deployment.pause', label: 'Pause', icon: 'fa-pause', run: pause })
		if (canResume) actions.push({ id: 'deployment.resume', label: 'Resume', icon: 'fa-play', run: resume })
		if (canRestart) {
			actions.push({
				id: 'deployment.restart',
				label: 'Restart',
				icon: 'fa-rotate-right',
				keywords: 'reboot',
				run: restart
			})
		}
		return registerPageActions(actions)
	})
</script>

<div class="masthead">
	<div class="masthead__top">
		<div class="masthead__identity">
			<span class="masthead__icon">
				<DeploymentStatusIcon
					action={deployment.action}
					status={deployment.status}
					url={deployment.statusUrl}
					type={deployment.type}
				/>
			</span>
			<div class="masthead__title-wrap">
				<h4 class="masthead__title">{deployment.name}</h4>
				<span class="masthead__image">{deployment.image}</span>
			</div>
		</div>
		<div class="masthead__actions">
			{#if canRestart}
				<span class="inline-flex" title={can('deployment.deploy') ? null : denyTooltip('deployment.deploy')}>
					<button
						class="mast-btn"
						type="button"
						disabled={!can('deployment.deploy')}
						aria-disabled={!can('deployment.deploy')}
						onclick={restart}
					>
						<i class="fa-solid fa-rotate-right"></i> Restart
					</button>
				</span>
			{/if}
			{#if canPause}
				<span class="inline-flex" title={can('deployment.deploy') ? null : denyTooltip('deployment.deploy')}>
					<button
						class="mast-btn"
						type="button"
						disabled={!can('deployment.deploy')}
						aria-disabled={!can('deployment.deploy')}
						onclick={pause}
					>
						<i class="fa-solid fa-pause"></i> Pause
					</button>
				</span>
			{/if}
			{#if canResume}
				<span class="inline-flex" title={can('deployment.deploy') ? null : denyTooltip('deployment.deploy')}>
					<button
						class="mast-btn"
						type="button"
						disabled={!can('deployment.deploy')}
						aria-disabled={!can('deployment.deploy')}
						onclick={resume}
					>
						<i class="fa-solid fa-play"></i> Resume
					</button>
				</span>
			{/if}
			{#if !isStatic}
				{#if can('deployment.deploy')}
					<a
						class="mast-btn is-primary"
						href={`/deployment/deploy?project=${project}&location=${deployment.location}&name=${deployment.name}`}
					>
						<i class="fa-solid fa-rocket"></i> Deploy New Revision
					</a>
				{:else}
					<span class="inline-flex" title={denyTooltip('deployment.deploy')}>
						<button class="mast-btn is-primary" type="button" disabled aria-disabled="true">
							<i class="fa-solid fa-rocket"></i> Deploy New Revision
						</button>
					</span>
				{/if}
			{/if}
		</div>
	</div>

	<div class="masthead__meta">
		{#if showStatusPill}
			<span class="status-pill" data-tone={statusTone}>
				<span class="meta__dot" data-tone={statusTone}></span>
				{statusLabel}
			</span>
			<span class="meta__divider"></span>
		{/if}
		<span class="meta">
			<span class="meta__label">Type</span>
			<span class="meta__value">
				{format.deploymentType(deployment.type)}{deployment.internal ? ' · Internal' : ''}
			</span>
		</span>
		<span class="meta__divider"></span>
		<span class="meta">
			<span class="meta__label">Location</span>
			<span class="meta__value is-mono">{deployment.location}</span>
		</span>
		<span class="meta__divider"></span>
		<span class="meta">
			<span class="meta__label">Revision</span>
			<span class="meta__value">#{deployment.revision}</span>
		</span>
	</div>

	<DeploymentPodErrors
		compact
		url={deployment.errorsUrl}
		status={deployment.status}
		action={deployment.action}
		type={deployment.type}
		internalAddress={deployment.internalAddress}
	/>
</div>

<style>
	.masthead {
		display: flex;
		flex-direction: column;
		gap: 0.85rem;
		padding: 1rem 1.25rem;
		background: linear-gradient(180deg, hsl(var(--hsl-base-200)) 0%, hsl(var(--hsl-base-100)) 100%);
		border: 1px solid hsl(var(--hsl-content) / 0.08);
		border-radius: 10px;
		box-shadow:
			inset 0 1px 0 hsl(var(--hsl-content) / 0.04),
			0 1px 2px hsl(var(--hsl-content) / 0.04);
		margin-bottom: 1.5rem;
	}

	.masthead__top {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 1.5rem;
		flex-wrap: wrap;
	}

	.masthead__identity {
		display: flex;
		align-items: flex-start;
		gap: 0.65rem;
		min-width: 0;
		flex: 1;
	}

	.masthead__icon {
		font-size: 1.35rem;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding-top: 0.2rem;
	}

	.masthead__title-wrap {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		min-width: 0;
	}

	.masthead__title {
		font-family: var(--ffml-primary);
		font-size: 1.6rem;
		font-weight: 800;
		line-height: 1.1;
		color: hsl(var(--hsl-content));
		letter-spacing: -0.02em;
		overflow-wrap: anywhere;
		margin: 0;
	}

	.masthead__image {
		font-family: var(--ffml-mono);
		font-size: 0.8125rem;
		color: hsl(var(--hsl-content) / 0.55);
		overflow-wrap: anywhere;
		word-break: break-all;
	}

	.masthead__actions {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		flex-wrap: wrap;
	}

	/* Action pill — sans, matches project's button family in spirit but with
	   a slightly tighter footprint for the masthead. */
	.mast-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
		background: transparent;
		border: 1px solid hsl(var(--hsl-content) / 0.15);
		border-radius: 6px;
		padding: 0 0.85rem;
		height: 2rem;
		color: hsl(var(--hsl-content));
		font-family: var(--ffml-primary);
		font-size: 0.8125rem;
		font-weight: 500;
		cursor: pointer;
		text-decoration: none;
		transition:
			background 0.15s ease,
			color 0.15s ease,
			border-color 0.15s ease;
	}
	.mast-btn:hover:not(:disabled) {
		background: hsl(var(--hsl-content) / 0.05);
		color: hsl(var(--hsl-content));
		border-color: hsl(var(--hsl-content) / 0.2);
	}
	.mast-btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	.mast-btn.is-primary {
		background: hsl(var(--hsl-primary));
		border-color: hsl(var(--hsl-primary));
		color: hsl(var(--hsl-primary-content));
	}
	.mast-btn.is-primary:hover:not(:disabled) {
		background: hsl(var(--hsl-primary) / 0.92);
		border-color: hsl(var(--hsl-primary) / 0.92);
	}

	/* Meta strip — sans, normal case. Labels are dim, values pop. Mono is
	   reserved for the location id which is a machine identifier. */
	.masthead__meta {
		display: flex;
		align-items: center;
		gap: 0.85rem;
		flex-wrap: wrap;
		padding-top: 0.6rem;
		border-top: 1px solid hsl(var(--hsl-content) / 0.06);
	}

	.meta {
		display: inline-flex;
		align-items: baseline;
		gap: 0.35rem;
		font-family: var(--ffml-primary);
		font-size: 0.8125rem;
		min-width: 0;
	}

	.meta__label {
		color: hsl(var(--hsl-content) / 0.5);
	}

	.meta__value {
		color: hsl(var(--hsl-content));
		font-weight: 500;
		font-variant-numeric: tabular-nums;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.meta__value.is-mono {
		font-family: var(--ffml-mono);
		font-size: 0.75rem;
	}

	.status-pill {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.1rem 0.55rem;
		border-radius: 999px;
		font-family: var(--ffml-primary);
		font-size: 0.75rem;
		font-weight: 600;
	}

	.status-pill[data-tone='warn'] {
		background: hsl(var(--hsl-warning) / 0.12);
		color: hsl(var(--hsl-warning));
	}

	.status-pill[data-tone='negative'] {
		background: hsl(var(--hsl-negative) / 0.12);
		color: hsl(var(--hsl-negative));
	}

	.meta__dot {
		display: inline-block;
		width: 0.5rem;
		height: 0.5rem;
		border-radius: 50%;
		background: hsl(var(--hsl-content) / 0.4);
	}
	.meta__dot[data-tone='positive'] {
		background: hsl(var(--hsl-positive));
		animation: live-pulse 1.8s ease-out infinite;
	}
	.meta__dot[data-tone='warn'] {
		background: hsl(var(--hsl-warning));
	}
	.meta__dot[data-tone='negative'] {
		background: hsl(var(--hsl-negative));
	}

	@keyframes live-pulse {
		0%,
		100% {
			box-shadow: 0 0 0 0 hsl(var(--hsl-positive) / 0.55);
		}
		60% {
			box-shadow: 0 0 0 6px hsl(var(--hsl-positive) / 0);
		}
	}

	.meta__divider {
		width: 1px;
		height: 0.85rem;
		background: hsl(var(--hsl-content) / 0.1);
	}

	@media (max-width: 768px) {
		.masthead {
			padding: 0.85rem 1rem;
		}
		.masthead__title {
			font-size: 1.3rem;
		}
		.masthead__top {
			flex-direction: column;
			align-items: stretch;
		}
		.masthead__actions {
			width: 100%;
		}
		.meta__value {
			white-space: normal;
		}
	}
</style>
