import { redirect, error } from '@sveltejs/kit'
import api from '#lib/api/index.ts'
import type { PageLoad } from './$types'

export const load: PageLoad = async ({ url, parent, fetch }) => {
	const { project } = await parent()
	const location = url.searchParams.get('location') ?? ''

	if (!location) {
		redirect(302, `/transform?project=${project}`)
	}

	const res = await api.invoke<Api.TransformZone>('transform.get', { project, location }, fetch)
	// You only reach manage for a configured location — a missing zone means
	// transform isn't configured here, so send the user back to the index.
	if (!res.ok) {
		if (res.error?.notFound) redirect(302, `/transform?project=${project}`)
		error(500, res.error?.message)
	}
	if (!res.result) redirect(302, `/transform?project=${project}`)

	return {
		project,
		location,
		zone: res.result
	}
}
