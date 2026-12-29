import { redirect, error } from '@sveltejs/kit'
import api from '#lib/api/index.ts'
import type { PageLoad } from './$types'

export const load: PageLoad = async ({ url, fetch }) => {
	const id = url.searchParams.get('id')
	if (!id) redirect(302, '/billing')

	const billingAccount = await api.invoke<Api.BillingAccount>('billing.get', { id }, fetch)
	if (!billingAccount.ok) {
		if (billingAccount.error?.notFound) redirect(302, '/billing')
		error(500, billingAccount.error?.message)
	}
	if (!billingAccount.result) redirect(302, '/billing')

	// Load the invoices too so the overview can surface an "amount due" summary
	// and the latest invoice — the accountant's landing view. Best-effort: a
	// failure here must not break the account page, so fall back to an empty list.
	const invoices = await api.invoke<Api.List<Api.InvoiceListItem>>(
		'billing.listInvoices',
		{ billingAccountId: id },
		fetch
	)

	return {
		billingAccount: billingAccount.result,
		invoices: invoices.result?.items ?? []
	}
}
