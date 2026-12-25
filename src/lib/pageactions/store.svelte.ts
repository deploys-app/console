// Context-specific actions the current page contributes to the command palette.
// SearchModal (mounted once in the authed shell, above the project layout) reads
// this store to surface the current page's actions at the top of the palette, so
// the console is operable keyboard-only. A page registers its actions inside an
// $effect so navigating away (component destroy) always clears them, and the set
// re-registers when the derived state that gates the actions (e.g. can-pause)
// changes. Svelte context can't carry this — SearchModal lives above the page —
// so it's a module-level rune store, mirroring #lib/modal/store.svelte.ts.
//
// Multiple components can contribute at once (a section layout AND a tab page, or
// a detail Header AND a ListTable within a tab), so registrations stack: each
// call adds an independent set and the palette sees every set concatenated in
// registration order (so a Header that mounts before its tab's ListTable leads).

/**
 * A single context action offered by the current page. `href` navigates;
 * `run` invokes an imperative handler (e.g. opens a confirm dialog) — set one.
 * Only actionable items should be registered (omit anything the user lacks
 * permission for or that doesn't apply to the current state), so the palette
 * never lists a disabled row.
 */
export interface PageAction {
	id: string // stable key, unique within the page's action set
	label: string // primary text (the thing you'd type)
	icon?: string // Font Awesome class, e.g. `fa-pause`
	keywords?: string // extra searchable text, never shown
	href?: string // navigation target (mutually exclusive with `run`)
	run?: () => void // imperative handler (mutually exclusive with `href`)
}

interface Registration {
	items: PageAction[]
}

// Source of truth, deliberately NOT reactive. Svelte runs an effect's cleanup
// against the state values from before the current flush, so when a page's effect
// registers and re-runs within one flush, a cleanup that looked its set up in
// $state would not find it. The set would leak, and the re-registered actions
// would then crash the palette with each_key_duplicate.
let registrations: Registration[] = []

// Reactive snapshot of `registrations`, only ever written here and read by the
// palette through allPageActions().
let published = $state.raw<Registration[]>([])

function publish (next: Registration[]) {
	registrations = next
	published = next
}

/**
 * All registered actions, flattened in registration order. Reads the store
 * in a tracked context (SearchModal calls this inside a $derived), so the palette
 * recomputes whenever a page's actions change.
 */
export function allPageActions (): PageAction[] {
	return published.flatMap((s) => s.items)
}

/**
 * Register a set of actions for the current page, added after any already
 * registered. Returns a cleanup that removes only this set.
 *
 * Callers register from inside a page $effect. Neither registering nor cleaning up
 * reads reactive state, so the calling effect never depends on the store (which
 * would re-trigger it forever). The writes still notify SearchModal, whose
 * $derived reads the store in its own tracked context.
 */
export function registerPageActions (items: PageAction[]): () => void {
	const registration: Registration = { items }
	publish([...registrations, registration])
	return () => publish(registrations.filter((r) => r !== registration))
}
