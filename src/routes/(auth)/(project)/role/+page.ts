import { listLoad } from '#lib/loaders.ts'

export const load = listLoad<Api.Role, 'roles'>('role.list', 'roles')
