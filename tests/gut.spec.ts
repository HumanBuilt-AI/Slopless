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
  await expect(page.locator('.gut')).toContainText('2 / 30')
  await btn('Close').click()
  await btn('Skip to library').click()
  await btn('Gut Check').click()
  await expect(page.locator('.gut')).toContainText('2 / 30')
  await page.keyboard.press('Escape')
  await page.reload()
  await btn('Get started').click()
  await btn('Try Gut Check').click()
  await expect(page.locator('.gut')).toContainText('2 / 30')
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
  for (let i = 0; i < 29; i++) await page.keyboard.press('ArrowUp')
  await expect(btn('Save round')).toBeVisible()
  const downloaded = page.waitForEvent('download')
  await btn('Download JSON').click()
  const data = JSON.parse(
    await (await import('node:fs/promises')).readFile(await (await downloaded).path(), 'utf8'),
  )
  expect(data).toHaveLength(30)
  expect(data.slice(24).every((a: { reaction: string }) => a.reaction === 'No preference')).toBe(
    true,
  )
  expect(data[0].reaction).toBe('❤️ Love it')
  await btn('Undo').click()
  await expect(page.locator('.gut')).toContainText('30 / 30')
  await page.keyboard.press('ArrowLeft')
  await btn('New round').click()
  await btn('Replace round').click()
  await expect(page.locator('.gut')).toContainText('1 / 30')
})

test('optional round previews its influence, retries failures and restores saved settings', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', 'yes')
      localStorage.setItem(
        'slopless-gut-v1-local',
        JSON.stringify({ order: Array.from({ length: 12 }, (_, i) => i + 1), votes: [1] }),
      )
    }
  })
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
  for (let i = 1; i < 12; i++) {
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
  expect(settings.gutCheck).toEqual({ version: 1, enabled: true, votes })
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

test('matched comparisons support inspection, undo, resume, save and pause', async ({ page }) => {
  const settings = initialSettings()
  settings.revision = 1
  await page.route('**/api/library', (route) => {
    if (route.request().method() === 'GET')
      return route.fulfill({ json: { ...examples(), settings } })
    const body = route.request().postDataJSON()
    expect(body.action).toBe('gut-check')
    settings.gutCheck = body.result
    settings.revision++
    return route.fulfill({ json: settings })
  })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const open = async () => {
    await page.goto('/')
    await button('Gut Check').click()
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open()
  const gut = page.locator('.gut')
  const first = page.locator('.gut-option img').first()
  for (let i = 0; i < 30; i++) {
    await expect(gut).toContainText(i + 1 + ' / 30')
    const card = i < 24 ? page.locator('.gut-card img') : first
    const src = (await card.getAttribute('src'))!
    const odd = Number(src.match(/(\d+)\.webp/)![1]) % 2 === 1
    if (i < 24) {
      await page.keyboard.press(odd ? 'ArrowRight' : 'ArrowLeft')
      continue
    }
    if (i === 24) {
      await expect(page.locator('.gut-option img')).toHaveCount(2)
      await page.screenshot({ path: 'test-results/gut-pair.jpg' })
      await page.setViewportSize({ width: 375, height: 812 })
      expect(await gut.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true)
      await page.screenshot({ path: 'test-results/gut-pair-phone.jpg' })
      await button('Inspect B').click()
      await expect(page.locator('.gut-zoom')).toBeVisible()
      await page.keyboard.press('Escape')
      await page.keyboard.press('ArrowUp')
      await expect(gut).toContainText('26 / 30')
      await button('Undo').click()
      await expect(first).toHaveAttribute('src', src)
      await page.setViewportSize({ width: 1280, height: 800 })
      await open()
      await expect(first).toHaveAttribute('src', src)
    }
    if (i % 2) await page.keyboard.press(odd ? 'ArrowLeft' : 'ArrowRight')
    else await button(odd ? 'Choose A' : 'Choose B').click()
  }
  await expect(gut).toContainText('Usability priorities')
  await expect(gut).toContainText('Descriptive action labels')
  await button('Save and use in briefs').click()
  await expect(button('Pause in briefs')).toBeVisible()
  const result = settings.gutCheck
  if (result?.version !== 2) throw Error('Expected a saved contrast round')
  expect(result.answers).toHaveLength(30)
  expect(result.answers.every((a) => a.vote === (a.id % 2 ? 2 : 0))).toBe(true)
  await open()
  await button('Pause in briefs').click()
  await expect(button('Use in briefs')).toBeVisible()
  await button('New round').click()
  await button('Replace round').click()
  await expect(gut).toContainText('1 / 30')
  await button('Return to saved round').click()
  await expect(button('Use in briefs')).toBeVisible()
})

test('a hosted preview can finish and export without replacing the live round', async ({
  page,
}) => {
  const settings = initialSettings()
  settings.revision = 1
  settings.gutCheck = { version: 1, enabled: true, votes: [1, 1, 2, 1, 1, 0, 1, 1, 2, 1, 1, 0] }
  await page.route('**/api/library', (route) => {
    expect(route.request().method()).toBe('GET')
    return route.fulfill({ json: { ...examples(), settings, gutPreview: true } })
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Gut Check').click()
  await expect(page.locator('.gut')).toContainText('Original round')
  await expect(button('Remove round')).toHaveCount(0)
  await button('New round · 30 reactions').click()
  await button('Replace round').click()
  for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowUp')
  await expect(button('Download JSON')).toBeVisible()
  await expect(button('Save round')).toHaveCount(0)
  await expect(page.locator('.gut')).toContainText('live settings stay unchanged')
  await button('Return to saved round').click()
  await expect(page.locator('.gut-summary')).toContainText('Soft gradient backgrounds')
})
