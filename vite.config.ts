import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { pagesDirectes } from './vite.pagesDirectes'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), pagesDirectes()],
})
