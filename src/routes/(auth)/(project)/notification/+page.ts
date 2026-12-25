import { listLoad } from '#lib/loaders.ts'

export const load = listLoad<Api.NotificationItem, 'channels'>('notification.list', 'channels')
