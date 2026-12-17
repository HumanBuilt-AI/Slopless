import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:3219'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.auth.ts',
  workers: 1,
  use: { baseURL, channel: process.env.TEST_BROWSER || 'chrome', screenshot: 'only-on-failure' },
  webServer: {
    command: 'npm run dev -- --port 3219',
    url: baseURL,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: 'https://slopless-test.invalid',
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
      OPENAI_API_KEY: '',
    },
  },
})
