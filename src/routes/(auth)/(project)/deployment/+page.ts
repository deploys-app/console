import { listLoad } from '#lib/loaders.ts'

export const load = listLoad<Api.DeploymentListItem, 'deployments'>('deployment.list', 'deployments')
