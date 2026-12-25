import { listLoad } from '#lib/loaders.ts'

export const load = listLoad<Api.WorkloadIdentity, 'workloadIdentities'>('workloadIdentity.list', 'workloadIdentities')
