import { listLoad } from '#lib/loaders.ts'

export const load = listLoad<Api.MetricSourceItem, 'metricSources'>('metricSource.list', 'metricSources')
