import { test, expect } from '@playwright/test'
import { examples } from '../src/lib/examples'
import { initialSettings } from '../src/lib/directions'
test('optional welcome deck, navigation, gestures and local results', async ({ page }) => {
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { ...examples(), settings: initialSettings() } }),
  )
  const btn = (name: string) => page.getByRole('button', { name, exact: true })
  await page.goto('/')
  await btn('Try Gut Check').click()
  const card = page.locator('.gut-card')
  await expect(card.locator('img')).toBeVisible()
  const r = (await card.boundingBox())!
  const x = r.x + r.width / 2,
    y = r.y + r.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 120, y, { steps: 6 })
  await page.mouse.up()
  await expect(page.locator('.gut')).toContainText('2 / 12')
  await btn('Close').click()
  await btn('Skip to library').click()
  await btn('Gut Check').click()
  await expect(page.locator('.gut')).toContainText('2 / 12')
  await page.keyboard.press('Escape')
  await page.reload()
  await btn('Get started').click()
  await btn('Try Gut Check').click()
  await expect(page.locator('.gut')).toContainText('2 / 12')
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 375, height: 812 })
  await btn('Open navigation').click()
  await btn('Gut Check').click()
  await expect(card.locator('img')).toBeVisible()
  expect(await page.locator('.gut').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true)
  await btn('Inspect').click()
  await expect(page.locator('.gut-zoom')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(card).toBeVisible()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (let i = 0; i < 11; i++) await page.keyboard.press('ArrowUp')
  await expect(btn('Save results')).toBeVisible()
  const downloaded = page.waitForEvent('download')
  await btn('Save results').click()
  const data = JSON.parse(
    await (await import('node:fs/promises')).readFile(await (await downloaded).path(), 'utf8'),
  )
  expect(data).toHaveLength(12)
  expect(data[0].reaction).toBe('❤️ Love it')
  await btn('Undo').click()
  await expect(page.locator('.gut')).toContainText('12 / 12')
  await page.keyboard.press('ArrowLeft')
  await btn('New round').click()
  await btn('Replace round').click()
  await expect(page.locator('.gut')).toContainText('1 / 12')
})
