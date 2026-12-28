<script lang="ts">
	import type { Snippet } from 'svelte'
	import { onMount } from 'svelte'
	import { browser } from '$app/env'
	import { beforeNavigate, onNavigate } from '$app/navigation'
	import { updated } from '$app/state'

	const { children }: { children: Snippet } = $props()

	// Mark the document once the client has hydrated and every component's event
	// handlers are wired (onMount flushes after the whole tree mounts). This is a
	// hydration signal for e2e tests: a one-shot input (a "/" keypress, a dropdown
	// click) dispatched before hydration lands on nothing and is lost, which under
	// dev-server on-demand-compile load (parallel workers) produced flaky "modal
	// never opened" failures. Tests wait for this attribute after navigating so
	// they never race hydration. Harmless in production.
	onMount(() => {
		document.documentElement.dataset.hydrated = ''
	})

	if (browser) {
		beforeNavigate(({ cancel, willUnload, to, shallow }) => {
			// Shallow routing only rewrites the URL of the page we are already on (a
			// metrics range change), so it must not trigger the new-version reload.
			if (shallow) return
			if (updated.current && !willUnload && to?.url) {
				// A stale client must fully reload, and must not also run the
				// client navigation. Otherwise onNavigate starts a view transition
				// that waits on navigation.complete while this document unloads.
				cancel()
				location.href = to.url.href
			}
		})
	}

	// WebKit's update-callback timer is 4s. Past that it rejects `ready` with
	// TimeoutError ("View transition update callback timed out.") and, because
	// nothing else retains the ViewTransition, the rejection is unhandled.
	// Stay under the timer. A commit that loses the race snaps in afterwards.
	const VIEW_TRANSITION_UPDATE_BUDGET_MS = 3000

	// Animate page changes with the View Transitions API (progressive
	// enhancement — no-op where unsupported). Fires on every navigation that
	// can change what's rendered — path or query (project switch, filters) —
	// skipping only hash-only jumps within the same page.
	onNavigate((navigation) => {
		// A shallow navigation keeps the current page rendered, so there is nothing
		// to crossfade.
		if (navigation.shallow) return
		if (!document.startViewTransition) return
		if (
			navigation.from?.url.pathname === navigation.to?.url.pathname &&
			navigation.from?.url.search === navigation.to?.url.search
		) {
			return
		}
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
		// The mobile nav drawer closes as the navigation commits; its slide-out
		// must stay live — a view transition freezes it in the old snapshot and
		// ends with a visible jump mid-slide. Let the slide be the animation.
		if (document.querySelector('.app-layout.is-shown-sidebar')) return

		return new Promise((resolve) => {
			const transition = document.startViewTransition(async () => {
				resolve()
				// Resolve the callback even if the commit is slow or aborted.
				// Leaving it pending is what trips WebKit's update-callback timer.
				await new Promise<void>((settle) => {
					const timer = setTimeout(() => settle(), VIEW_TRANSITION_UPDATE_BUDGET_MS)
					navigation.complete.then(
						() => {
							clearTimeout(timer)
							settle()
						},
						() => {
							clearTimeout(timer)
							settle()
						}
					)
				})
			})
			// Attach in this turn. `ready` is the promise WebKit rejects unhandled;
			// `finished` is often already handled, and `updateCallbackDone` rejects
			// only if the callback above throws.
			transition.ready.catch(() => {})
			transition.updateCallbackDone.catch(() => {})
			transition.finished.catch(() => {})
		})
	})
</script>

{@render children?.()}
