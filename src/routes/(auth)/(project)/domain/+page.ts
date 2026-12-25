import { listLoad } from '#lib/loaders.ts'

export const load = listLoad<Api.Domain, 'domains'>('domain.list', 'domains')
