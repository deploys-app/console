import { defineEnvVars } from '@sveltejs/kit/env'

// SvelteKit only exposes the variables declared here, via `$app/env/private`.
// They are read when the server starts, never inlined at build time. None is
// mandatory (mock mode runs without any), so an unset variable reads as ''.
const optional = (value: string | undefined): string => value ?? ''

export const variables = defineEnvVars({
	API_ENDPOINT: { schema: optional },
	AUTH_ENDPOINT: { schema: optional },
	OAUTH2_CLIENT_ID: { schema: optional },
	OAUTH2_CLIENT_SECRET: { schema: optional },
	MOCK_API: { schema: optional }
})
