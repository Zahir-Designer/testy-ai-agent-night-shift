import { defineConfig } from '@playwright/test'

// Real Playwright runner, installed Chrome, no retries. The crew reads the JSON report
// from the file named by PLAYWRIGHT_JSON_OUTPUT_FILE.
export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.mjs',
  retries: 0,
  workers: 1,
  timeout: 15_000,
  reporter: [['json']],
  use: { channel: 'chrome', headless: true, actionTimeout: 3_000 }
})
