import { listLoad } from '#lib/loaders.ts'

export const load = listLoad<Api.SchedulerJob, 'jobs'>('scheduler.list', 'jobs')
