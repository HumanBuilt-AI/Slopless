import { test, expect } from '@playwright/test'
import { examples } from '../src/lib/examples'
import { initialSettings } from '../src/lib/directions'
test('guide switches agents, copies setup and works in mobile navigation', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { ...examples(), settings: { ...initialSettings(), revision: 1 } } }),
  )
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Get started').click()
  await expect(page.locator('.guide')).toContainText('claude mcp add')
  await button('Codex').click()
  for (const [label, value] of [
    ['Copy command', 'npm run mcp:connect'],
    ['Copy address', '127.0.0.1:3218/mcp'],
    ['Copy test prompt', 'get_design_brief'],
  ]) {
    await button(label).click()
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain(value)
  }
  await button('View Directions').click()
  await page.setViewportSize({ width: 375, height: 812 })
  await button('Open navigation').click()
  await button('Get started').click()
  await expect(page.locator('.guide')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
})
