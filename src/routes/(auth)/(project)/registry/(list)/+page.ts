import { listLoad } from '#lib/loaders.ts'

export const load = listLoad<Api.Repository, 'repositories'>('registry.list', 'repositories')
