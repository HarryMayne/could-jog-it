import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
// Relative base so the site works under any GitHub Pages repo name.
export default defineConfig({ base: './', plugins: [svelte()] })
