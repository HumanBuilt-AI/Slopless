import { test, expect } from '@playwright/test'

test('iPhones get a Slopless icon and name for the Home Screen', async ({ page, request }) => {
  await page.goto('/')
  const tag = (name: string) => page.locator(`meta[name="${name}"]`)
  await expect(tag('apple-mobile-web-app-title')).toHaveAttribute('content', 'Slopless')
  await expect(tag('apple-mobile-web-app-capable')).toHaveAttribute('content', 'yes')
  const icon = page.locator('link[rel="apple-touch-icon"]')
  await expect(icon).toHaveAttribute('sizes', '180x180')
  const file = await request.get((await icon.getAttribute('href'))!)
  expect(file.ok()).toBe(true)
  expect(file.headers()['content-type']).toBe('image/png')
})
