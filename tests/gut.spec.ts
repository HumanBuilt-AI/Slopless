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
  await expect(btn('Save round')).toBeVisible()
  const downloaded = page.waitForEvent('download')
  await btn('Download JSON').click()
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

test('optional round previews its influence, retries failures and restores saved settings', async ({
  page,
}) => {
  const settings = initialSettings()
  settings.revision = 1
  let fail = true
  await page.route('**/api/library', (route) => {
    if (route.request().method() === 'GET')
      return route.fulfill({ json: { ...examples(), settings } })
    const body = route.request().postDataJSON()
    expect(body.action).toBe('gut-check')
    expect(body.revision).toBe(settings.revision)
    if (fail) {
      fail = false
      return route.fulfill({ status: 503, json: { error: 'Could not save. Try again.' } })
    }
    settings.gutCheck = body.result ?? undefined
    settings.revision++
    return route.fulfill({ json: settings })
  })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await button('Gut Check').click()
  const votes = [1, 1, 2, 1, 1, 0, 1, 1, 2, 1, 1, 0]
  for (let i = 0; i < 12; i++) {
    const card = page.locator('.gut-card img')
    await expect(page.locator('.gut')).toContainText(i + 1 + ' / 12')
    const id = Number((await card.getAttribute('src'))!.match(/(\d+)\.webp/)![1])
    await page.keyboard.press(['ArrowLeft', 'ArrowUp', 'ArrowRight'][votes[id - 1]])
  }
  await expect(page.locator('.gut-summary')).toContainText('Soft gradient backgrounds')
  expect(settings.gutCheck).toBeUndefined()
  await button('Save and use in briefs').click()
  await expect(page.getByRole('dialog', { name: 'Gut Check' }).getByRole('alert')).toContainText(
    'Could not save',
  )
  await button('Save and use in briefs').click()
  await expect(button('Pause in briefs')).toBeVisible()
  expect(settings.gutCheck?.votes).toEqual(votes)
  await page.screenshot({ path: 'test-results/gut-check.jpg' })
  await page.setViewportSize({ width: 375, height: 812 })
  await expect
    .poll(() => page.locator('.gut').evaluate((e) => e.scrollWidth <= e.clientWidth))
    .toBe(true)
  await page.screenshot({ path: 'test-results/gut-phone.jpg' })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.reload()
  await button('Build brief').click()
  await page.getByLabel('What are you designing?').fill('Design settings')
  await button('Generate brief').click()
  await expect(page.locator('.brief')).toContainText('soft gradient backgrounds')
  await page.keyboard.press('Escape')
  await button('Gut Check').click()
  await button('Pause in briefs').click()
  await expect(button('Use in briefs')).toBeVisible()
  expect(settings.gutCheck?.enabled).toBe(false)
  await button('Remove round').click()
  await button('Remove saved round').click()
  await expect(page.locator('.gut-card img')).toBeVisible()
  expect(settings.gutCheck).toBeUndefined()
})
