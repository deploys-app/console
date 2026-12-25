import { listLoad } from '#lib/loaders.ts'

export const load = listLoad<Api.PullSecret, 'pullSecrets'>('pullSecret.list', 'pullSecrets')
