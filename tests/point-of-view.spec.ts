import { test, expect, type Page } from '@playwright/test'
import { examples } from '../src/lib/examples'
import { initialSettings } from '../src/lib/directions'

async function open(page: Page, count = 9, phone = false) {
  const settings = initialSettings()
  settings.directions[0].prefer = 'I love confident type, intentional asymmetry and warm light.'
  settings.directions[0].avoid =
    "Avoid excessive rounded corners, stock photos. Don't play it safe."
  settings.gutCheck = {
    version: 1,
    enabled: true,
    votes: [1, 1, 2, 1, 1, 0, 1, 1, 2, 1, 1, 0],
  }
  const library = examples()
  await page.route('**/api/library', (route) =>
    route.fulfill({
      json: { ...library, references: library.references.slice(0, count), settings },
    }),
  )
  const btn = (name: string) => page.getByRole('button', { name, exact: true })
  await page.goto('/')
  await btn('Skip to library').click()
  if (phone) await btn('Open navigation').click()
  await btn('Point of View').click()
  return btn
}
const visible = (page: Page) =>
  page
    .locator('.pov-shot')
    .evaluateAll((all) => all.filter((e) => getComputedStyle(e).visibility === 'visible').length)

test('the film plays, pauses, scrubs and lands on the poster', async ({ page }) => {
  const btn = await open(page)
  const scrub = page.getByLabel('Position in the film')
  await expect.poll(async () => Number(await scrub.inputValue())).toBeGreaterThan(5)
  await btn('Pause film').click()
  const held = await scrub.inputValue()
  await page.waitForTimeout(400)
  expect(await scrub.inputValue()).toBe(held)
  for (const at of ['200', '300', '400', '700', '1000']) {
    await scrub.fill(at)
    expect(await visible(page)).toBe(1)
  }
  await btn('Play film').click()
  await expect(page.getByRole('img', { name: /^Don’t play it safe/ })).toBeVisible()
  await expect(page.locator('.pov-poster')).toHaveClass(/pov-round/)
  await expect(page.getByText('You wrote that you avoid rounded corners')).toBeVisible()
  // Scrolling walks past the pictures and ends at the wall.
  const wall = page.locator('.pov-wall')
  await expect(wall).toBeHidden()
  const walk = (await page.locator('.pov-walk').boundingBox())!
  await page.mouse.move(600, 400)
  await page.evaluate((y) => scrollTo(0, y), walk.y + walk.height * 0.3)
  await expect(page.locator('.pov-world i:visible').first()).toBeVisible()
  await page.evaluate((y) => scrollTo(0, y), walk.y + walk.height - 760)
  await expect(wall).toBeVisible()
  await expect(wall.locator('.pov-hang img')).toHaveCount(9)
  await btn('Keep answering').click()
  await expect(page.getByRole('dialog', { name: 'Gut Check' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.locator('.pov-notes').getByRole('button', { name: 'Edit direction' }).click()
  await expect(page.locator('.pov')).toHaveCount(0)
})
test('reduced motion opens on the poster and a phone fits', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const btn = await open(page, 9, true)
  await expect(page.locator('.pov-poster')).toBeVisible()
  await expect(page.locator('.pov-film')).toHaveCount(0)
  await expect(page.locator('.pov-wall')).toBeVisible()
  await expect(page.locator('.pov-world')).toBeHidden()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await btn('Library').click()
  await expect(page.getByRole('heading', { name: 'All references' })).toBeVisible()
})
test('a nearly empty library explains what the page needs', async ({ page }) => {
  const btn = await open(page, 2)
  await expect(page.getByText('Save at least three references')).toBeVisible()
  await btn('Go to your library').click()
  await expect(page.getByRole('heading', { name: 'All references' })).toBeVisible()
})
