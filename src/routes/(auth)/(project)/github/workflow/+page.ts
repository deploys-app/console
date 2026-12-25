import api from '#lib/api/index.ts'
import { hasPermission } from '#lib/permission.ts'
import type { PageLoad } from './$types'

export const load: PageLoad = async ({ parent, url, fetch }) => {
	const { project, permissions, permissionsAdmin } = await parent()

	const [links, locations, envGroups, pullSecrets, githubPullRole] = await Promise.all([
		api.invoke<Api.List<Api.GithubLink>>('github.list', { project }, fetch),
		api.invoke<Api.List<Api.Location>>('location.list', { project }, fetch),
		api.invoke<Api.List<Api.EnvGroupListItem>>('envGroup.list', { project }, fetch),
		// No location => every location's pull secrets; the generator filters by
		// the selected location client-side.
		api.invoke<Api.List<Api.PullSecret>>('pullSecret.list', { project }, fetch),
		// Decides whether provisioning the dedicated pull service account still
		// needs role.create (vs. the shared github-pull role already existing).
		api.invoke<Api.Role>('role.get', { project, role: 'github-pull' }, fetch)
	])

	const items = links.result?.items ?? []

	// Preselect the repo named in ?repo= when it's actually linked (the
	// repositories page links here with the card's repo); otherwise fall back to
	// the first linked repo.
	const repoParam = url.searchParams.get('repo')
	const initialRepo = items.find((l) => l.repository === repoParam)?.repository ?? items[0]?.repository ?? ''

	const githubPullRoleExists = githubPullRole.ok && !!githubPullRole.result
	// The "create dedicated pull secret" flow needs to: make a pull-only service
	// account, mint a key, bind the registry.pull role, and create the pull
	// secret. Gate the affordance on that whole set (lowercase canonical names,
	// matching the server's effective grants), plus role.create only when the
	// shared github-pull role doesn't exist yet.
	const canProvisionPullSecret =
		hasPermission(permissions, permissionsAdmin, 'serviceaccount.create') &&
		hasPermission(permissions, permissionsAdmin, 'serviceaccount.key.create') &&
		hasPermission(permissions, permissionsAdmin, 'pullsecret.create') &&
		hasPermission(permissions, permissionsAdmin, 'role.bind') &&
		(githubPullRoleExists || hasPermission(permissions, permissionsAdmin, 'role.create'))

	return {
		links: items,
		initialRepo,
		locations: locations.result?.items ?? [],
		envGroups: envGroups.result?.items ?? [],
		pullSecrets: pullSecrets.result?.items ?? [],
		canProvisionPullSecret,
		error: links.error
	}
}
