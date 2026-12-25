import adapterNode from '@sveltejs/adapter-node'
import { sveltekit } from '@sveltejs/kit/vite'
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			preprocess: [vitePreprocess()],
			adapter: adapterNode(),
			alias: {
				$style: './src/style',
				$types: './src/types'
			},
			version: {
				pollInterval: 60 * 1000 // 1 min
			}
		})
	]
})
