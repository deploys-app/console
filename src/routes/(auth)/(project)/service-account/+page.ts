import { listLoad } from '#lib/loaders.ts'

export const load = listLoad<Api.ServiceAccount, 'serviceAccounts'>('serviceAccount.list', 'serviceAccounts')
