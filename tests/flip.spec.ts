import { expect, test, type Locator, type Page } from '@playwright/test'
import { examples } from '../src/lib/examples'
import { initialSettings } from '../src/lib/directions'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const show = (page: Page) => button(page, 'Show details for Forma Studio')
const back = (page: Page) => button(page, 'Show image for Forma Studio')

async function studio(page: Page) {
  const library = examples()
  const references = library.references.map((r) =>
    r.title === 'Forma Studio' ? { ...r, source: 'https://www.example.com/work' } : r,
  )
  await page.route('**/api/library', (route) =>
    route.fulfill({
      json: { ...library, references, settings: { ...initialSettings(), revision: 1 } },
    }),
  )
  await page.goto('/')
  await button(page, 'Open Studio site folder').click()
  await expect(show(page)).toBeVisible()
}
const card = (page: Page): Locator =>
  page.locator('.library-grid article').filter({ hasText: 'Forma Studio' }).locator('.flip')

async function drag(page: Page, dx: number, dy = 0) {
  const box = (await card(page).boundingBox())!
  const x = box.x + box.width / 2 - dx / 2,
    y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 })
  await page.mouse.move(x + dx, y + dy, { steps: 4 })
  // Hold still so the distance decides the side, not the speed.
  await page.waitForTimeout(120)
  await page.mouse.up()
}

test('a reference flips to its details and still opens', async ({ page }, info) => {
  await studio(page)
  await expect(back(page)).toHaveCount(0)
  await show(page).click()
  await expect(back(page)).toBeVisible()
  await expect(show(page)).toHaveCount(0)
  const details = card(page).locator('.reference-back')
  await expect(details).toContainText('Lead with the studio name')
  await expect(details).toContainText('Architecture, Portfolio, Typography')
  await expect(details.getByRole('link', { name: 'example.com' })).toHaveAttribute(
    'href',
    'https://www.example.com/work',
  )
  await page.mouse.move(0, 0)
  await page.waitForTimeout(900)
  await page.screenshot({ path: info.outputPath('flipped.png') })

  await button(page, 'Open').click()
  await expect(page.getByRole('dialog', { name: 'Reference details' })).toBeVisible()
  await page.keyboard.press('Escape')
  await details.locator('.words').click()
  await expect(show(page)).toBeVisible()

  await button(page, 'Open Forma Studio').click()
  await expect(page.getByRole('dialog', { name: 'Reference details' })).toBeVisible()
})

test('a card follows a sideways drag and turns at most once', async ({ page }) => {
  await studio(page)
  await drag(page, 40)
  await expect(show(page)).toBeVisible()
  await drag(page, 200)
  await expect(back(page)).toBeVisible()
  await drag(page, -200)
  await expect(show(page)).toBeVisible()
  await drag(page, 10, 90)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('the flip works by keyboard and without motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await studio(page)
  await show(page).focus()
  await page.keyboard.press('Enter')
  await expect(back(page)).toBeFocused()
  const transform = () =>
    card(page)
      .locator('.flip-card')
      .evaluate((el) => el.style.transform)
  expect(await transform()).toContain('rotateY(180deg)')
  await page.keyboard.press('Enter')
  await expect(show(page)).toBeFocused()
  expect(await transform()).toBe('')
})

test('list view keeps its previews plain and opens them', async ({ page }, info) => {
  await studio(page)
  await show(page).click()
  await button(page, 'List view').click()
  await expect(page.locator('.flip-back')).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('list.png') })
  await page.locator('.list .flip').first().click()
  await expect(page.getByRole('dialog', { name: 'Reference details' })).toBeVisible()
  await page.keyboard.press('Escape')
  await button(page, 'Grid view').click()
  await expect(show(page)).toBeVisible()
})

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('a tap flips and details stay inside the card', async ({ page }, info) => {
    await studio(page)
    await show(page).tap()
    await expect(back(page)).toBeVisible()
    await page.waitForTimeout(900)
    const cards = page.locator('.library-grid .flip-hit')
    for (let i = 0; i < (await cards.count()); i++)
      if (await cards.nth(i).isVisible())
        await cards
          .nth(i)
          .tap({ timeout: 2000 })
          .catch(() => {})
    await page.waitForTimeout(900)
    await page.screenshot({ path: info.outputPath('phone.png'), fullPage: true })
    const spill = await page
      .locator('.reference-back')
      .evaluateAll((nodes) => nodes.map((n) => n.scrollHeight - n.clientHeight))
    expect(Math.max(...spill)).toBeLessThanOrEqual(1)
    await page.getByRole('button', { name: 'Open', exact: true }).first().tap()
    await expect(page.getByRole('dialog', { name: 'Reference details' })).toBeVisible()
  })
})
