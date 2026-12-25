import { listLoad } from '#lib/loaders.ts'

export const load = listLoad<Api.EnvGroupListItem, 'envGroups'>('envGroup.list', 'envGroups')
