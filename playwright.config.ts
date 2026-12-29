import { defineConfig } from '@playwright/test'

// Быстрый прогон на исходниках и отдельная проверка собранной версии.
const preview = process.env.npm_lifecycle_event === 'verify'
const baseURL = `http://127.0.0.1:${preview ? 4173 : 5173}`

export default defineConfig({
  testDir: './web/tests',
  use: {
    baseURL,
    channel: process.env.PW_CHANNEL ?? 'chrome',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 720 } } },
    {
      name: 'phone',
      testIgnore: ['**/geometry.spec.ts', '**/rules.spec.ts', '**/reactions.spec.ts', '**/battle.spec.ts', '**/balance.spec.ts'],
      use: { viewport: { width: 800, height: 360 }, hasTouch: true, isMobile: true },
    },
  ],
  webServer: {
    command: preview ? 'npm run preview' : 'npm run dev',
    url: baseURL,
    reuseExistingServer: !preview && !process.env.CI,
  },
})
