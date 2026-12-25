import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { pagesDirectes } from './vite.pagesDirectes'
import { cloudflarePages } from './vite.cloudflare'
import { PUBLIC_LISTING_PAGES } from './src/lib/publicLocationsConfig'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), pagesDirectes(), cloudflarePages(PUBLIC_LISTING_PAGES.map((p) => `/offres/${p.slug}`))],
})
