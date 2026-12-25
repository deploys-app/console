import { listLoad } from '#lib/loaders.ts'

export const load = listLoad<Api.EmailDomain, 'domains'>('email.list', 'domains')
