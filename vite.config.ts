import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: '/day39/',
  build: { outDir: 'dist/day39' },
  plugins: [vue()],
})
