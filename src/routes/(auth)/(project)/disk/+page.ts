import { listLoad } from '#lib/loaders.ts'

export const load = listLoad<Api.Disk, 'disks'>('disk.list', 'disks')
