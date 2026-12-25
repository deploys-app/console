import { listLoad } from '#lib/loaders.ts'

export const load = listLoad<Api.Route, 'routes'>('route.list', 'routes')
