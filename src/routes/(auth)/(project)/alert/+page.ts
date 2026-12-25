import { listLoad } from '#lib/loaders.ts'

export const load = listLoad<Api.AlertItem, 'alerts'>('alert.list', 'alerts')
