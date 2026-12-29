import { defineConfig } from 'vite'
import { resolve } from 'node:path'

export default defineConfig({
  root: 'web',
  base: './',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    rolldownOptions: {
      input: ['index', 'towers'].map(name => resolve(import.meta.dirname, 'web', `${name}.html`)),
    },
  },
})
