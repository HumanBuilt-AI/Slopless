import { test, expect, type Page } from '@playwright/test'
import { examples } from '../src/lib/examples'
import { initialSettings, type Settings } from '../src/lib/directions'
import { addExamples, addGutChanges } from '../src/lib/gut-check'
import { randomPair } from '../src/lib/gut-pairs'
import { photos } from '../src/lib/gut-photos'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
// Stands in for the library so tests can inspect what was saved.
async function serve(page: Page, settings: Settings, options: { preview?: boolean } = {}) {
  const state = { settings, fail: false, saves: 0 }
  await page.route('**/api/library', (route) => {
    if (route.request().method() === 'GET')
      return route.fulfill({
        json: { ...examples(), settings: state.settings, gutPreview: options.preview },
      })
    if (state.fail) return route.fulfill({ status: 503, json: { error: 'Try again.' } })
    const body = route.request().postDataJSON()
    const next = structuredClone(state.settings)
    if (body.action === 'gut-add') {
      next.gutCheck = addGutChanges(next.gutCheck, body.changes)
      next.gutEvidence = addExamples(next.gutEvidence, body.changes.examples)
    } else {
      expect(body.action).toBe('gut-check')
      expect(body.revision).toBe(next.revision)
      if (body.result) next.gutCheck = body.result
      else delete next.gutCheck
    }
    next.revision++
    state.saves++
    state.settings = next
    return route.fulfill({ json: next })
  })
  return state
}
const count = (state: { settings: Settings }) =>
  state.settings.gutCheck?.version === 3 ? state.settings.gutCheck.count : 0

test('a finished round reopens on a new design, keeps going and teaches the default direction', async ({
  page,
}) => {
  const settings = initialSettings()
  settings.revision = 1
  settings.gutCheck = { version: 1, enabled: true, votes: [1, 1, 2, 1, 1, 0, 1, 1, 2, 1, 1, 0] }
  const state = await serve(page, settings)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await button(page, 'Gut Check').click()
  const gut = page.locator('.gut')
  await expect(gut).toContainText('12 rated')
  // Neutral votes, because the designs are random and mixed votes could cancel the earlier round.
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('ArrowUp')
    await expect(gut).toContainText(13 + i + ' rated')
    await expect(page.locator('.gut-card, .gut-pair')).toBeVisible()
  }
  await button(page, 'Your picks').click()
  await expect(page.locator('.gut-summary')).toContainText('Soft gradient backgrounds')
  await expect(page.locator('.gut-summary')).toContainText('Added to House style')
  await expect.poll(() => count(state)).toBe(52)
  await button(page, 'Pause in House style').click()
  await expect(button(page, 'Use in House style')).toBeVisible()
  expect(state.settings.gutCheck?.enabled).toBe(false)
  await button(page, 'Use in House style').click()
  await expect(button(page, 'Pause in House style')).toBeVisible()
  await button(page, 'Keep rating').click()
  await page.keyboard.press('ArrowUp')
  await expect(gut).toContainText('53 rated')
  await page.keyboard.press('Escape')
  await expect.poll(() => count(state)).toBe(53)

  await page.getByRole('button', { name: /^Directions/ }).click()
  await expect(page.locator('.learned')).toContainText('soft gradient backgrounds')
  await page.locator('.learned').getByRole('button', { name: 'Keep rating' }).click()
  await expect(gut).toContainText('53 rated')
  await button(page, 'Your picks').click()
  await button(page, 'Start over').click()
  await button(page, 'Clear my picks').click()
  await expect(gut).toContainText('0 rated')
  expect(state.settings.gutCheck).toBeUndefined()
})

test('swipes, undo, inspection and progress work on desktop and phone', async ({ page }) => {
  await serve(page, initialSettings())
  await page.goto('/')
  await button(page, 'Try Gut Check').click()
  const gut = page.locator('.gut')
  const card = page.locator('.gut-card')
  await expect(card.locator('img')).toBeVisible()
  await expect(page.locator('.vote-figure')).toHaveCount(3)
  const first = await card.locator('img').getAttribute('src')
  const r = (await card.boundingBox())!
  const x = r.x + r.width / 2,
    y = r.y + r.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 120, y, { steps: 6 })
  // The character for that vote shows on the card while it is dragged.
  await expect(card.locator('span')).toHaveCSS('background-image', /love\.webp/)
  await page.mouse.up()
  await expect(gut).toContainText('1 rated')
  await expect(gut.locator('p[role=status]')).toContainText('Look at you, having feelings.')
  await button(page, 'Undo').click()
  await expect(gut).toContainText('0 rated')
  await expect(card.locator('img')).toHaveAttribute('src', first!)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.keyboard.press('ArrowRight')
  await expect(gut).toContainText('1 rated')
  // Every other card is a side-by-side choice.
  const pair = page.locator('.gut-pair img').first()
  const second = await pair.getAttribute('src')
  await page.reload()
  await button(page, 'Try Gut Check').click()
  await expect(pair).toHaveAttribute('src', second!)
  await page.keyboard.press('ArrowUp')
  await expect(card).toBeVisible()

  await page.setViewportSize({ width: 375, height: 812 })
  const surface = (await page.locator('dialog').first().boundingBox())!
  expect(surface.y).toBeGreaterThanOrEqual(0)
  expect(surface.y + surface.height).toBeLessThanOrEqual(812)
  await button(page, 'Inspect').click()
  await expect(page.locator('.gut-zoom img')).toBeVisible()
  await page.keyboard.press('Escape')
  while (!(await page.locator('.gut-pair').count())) await page.keyboard.press('ArrowUp')
  expect(await gut.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true)
  await button(page, 'Inspect B').click()
  await expect(page.locator('.gut-zoom')).toBeVisible()
  await page.keyboard.press('Escape')
  await button(page, 'Choose B').click()
  await expect(page.locator('.gut-pair')).toHaveCount(0)
})

test('real images fit the card, credit their maker and link to the source', async ({ page }) => {
  await serve(page, initialSettings())
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await button(page, 'Try Gut Check').click()
  const gut = page.locator('.gut')
  const photo = page.locator('.gut-card.gut-photo')
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 812 })
    do await page.keyboard.press('ArrowUp')
    while (!(await photo.count()))
    const image = photo.locator('img')
    await expect
      .poll(() => image.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth))
      .toBeGreaterThan(0)
    // The reserved shape matches the file, so nothing is stretched or jumps as it loads.
    const [shape, file] = await image.evaluate((e: HTMLImageElement) => [
      e.clientWidth / e.clientHeight,
      e.naturalWidth / e.naturalHeight,
    ])
    expect(Math.abs(shape / file - 1)).toBeLessThan(0.02)
    const card = (await photo.boundingBox())!
    const stage = (await page.locator('.gut-stage').boundingBox())!
    expect(card.width).toBeLessThanOrEqual(stage.width + 1)
    expect(card.height).toBeLessThanOrEqual(stage.height + 1)
    expect(await gut.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true)
    await expect(gut.locator('.gut-credit')).toHaveAttribute('href', /^https:/)
  }
  await button(page, 'Inspect').click()
  const zoom = page.getByRole('dialog').last()
  await expect(zoom.locator('.gut-zoom img')).toBeVisible()
  await expect(zoom.locator('.gut-credit')).toContainText(', from ')
})

test('ratings survive a failed save and go out with the next ones', async ({ page }) => {
  const state = await serve(page, initialSettings())
  state.fail = true
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await button(page, 'Try Gut Check').click()
  const gut = page.locator('.gut')
  for (let i = 1; i <= 5; i++) {
    await page.keyboard.press('ArrowUp')
    await expect(gut).toContainText(i + ' rated')
  }
  await expect(gut).toContainText('Couldn’t save just now')
  state.fail = false
  await page.keyboard.press('ArrowUp')
  await expect.poll(() => count(state)).toBe(6)
  await expect(gut).toContainText('save as you go')
  await expect(gut).toContainText('6 rated')
})

test('a hosted preview never saves over the live library', async ({ page }) => {
  const settings = initialSettings()
  settings.revision = 1
  settings.gutCheck = { version: 1, enabled: true, votes: [1, 1, 2, 1, 1, 0, 1, 1, 2, 1, 1, 0] }
  const state = await serve(page, settings, { preview: true })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await button(page, 'Gut Check').click()
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowUp')
  await expect(page.locator('.gut')).toContainText('24 rated')
  await button(page, 'Your picks').click()
  await expect(page.locator('.gut-summary')).toContainText('live settings stay unchanged')
  await expect(button(page, 'Pause in House style')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('.gut')).toHaveCount(0)
  expect(state.saves).toBe(0)
})

test('each learned trait shows the designs that led to it', async ({ page }) => {
  const settings: Settings = { ...initialSettings(), revision: 1 }
  settings.gutCheck = {
    version: 3,
    enabled: true,
    count: 30,
    scores: { type: [9, 1], tone: [0, 8] },
  }
  const pair = { ...randomPair('type', []), family: 13 }
  const real = photos.find((p) => p.traits.type === 0)!
  settings.gutEvidence = [
    { pair, side: 0 },
    { pair: { ...pair, family: 2 }, side: 0 },
    { pair: { ...pair, family: 5 }, side: 1 },
    { photo: real.id, axis: 'type', side: 0 },
  ]
  const state = await serve(page, settings)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await button(page, 'Gut Check').click()
  await button(page, 'Your picks').click()
  const serif = page.locator('.evidence li').filter({ hasText: 'Serif headlines' })
  // The design that won for the opposite side is left out.
  await expect(serif.getByRole('button')).toHaveCount(3)
  await expect(page.locator('.gut-summary')).toContainText('they’ll appear as you rate more')
  await page.screenshot({ path: 'test-results/gut-evidence.png' })
  await button(page, 'Inspect Magazine cover').click()
  await expect(page.getByRole('img', { name: 'Magazine cover full size' })).toBeVisible()
  await page.keyboard.press('Escape')
  // A real image opens with its credit.
  await button(page, 'Inspect ' + real.name).click()
  await expect(page.locator('.gut-credit').last()).toContainText(real.by)
  await page.keyboard.press('Escape')
  await button(page, 'Back to rating').click()
  // The first choice between two versions adds its winner.
  await page.keyboard.press('ArrowUp')
  await expect(page.locator('.gut-pair')).toBeVisible()
  await button(page, 'Choose A').click()
  await page.keyboard.press('Escape')
  await expect.poll(() => state.settings.gutCheck!.version === 3 && count(state)).toBe(32)
  expect(state.settings.gutEvidence!.length).toBe(5)
  await page.getByRole('button', { name: /^Directions/ }).click()
  await page.getByText('Designs behind this').click()
  await expect(serif.getByRole('img').first()).toBeVisible()
  await expect(serif.getByRole('link')).toHaveAttribute('href', new RegExp(real.ref))
  await page.screenshot({ path: 'test-results/gut-evidence-directions.png' })
})
