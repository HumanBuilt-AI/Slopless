import { defineConfig } from '@playwright/test'
import { randomUUID } from 'node:crypto'
const baseURL = 'http://127.0.0.1:3218'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 45000,
  use: { baseURL, channel: process.env.TEST_BROWSER || 'chrome', screenshot: 'only-on-failure' },
  webServer: {
    command: 'npm start -- --port 3218',
    url: baseURL,
    timeout: 60000,
    reuseExistingServer: false,
    env: { SLOPLESS_DATA_DIR: '.local/test-' + randomUUID(), OPENAI_API_KEY: '' },
  },
})
