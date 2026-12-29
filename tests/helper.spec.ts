import { test, expect } from '@playwright/test'
import { examples } from '../src/lib/examples'
import { initialSettings } from '../src/lib/directions'

test.beforeEach(async ({ page }) => {
  const settings = initialSettings()
  settings.revision = 1
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { ...examples(), settings, setupScope: 'helper', vision: false } }),
  )
})

test('the paintbrush answers from the guide, keeps the chat open across pages and can be hidden', async ({
  page,
}) => {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const chat = page.getByRole('dialog', { name: 'Ask the paintbrush' })
  await button('Ask the paintbrush').click()
  await expect(chat.getByLabel('Your question')).toBeFocused()
  await expect(chat).toContainText('Answers come from the Slopless guide')

  await button('How do I connect Claude Code?').click()
  await expect(chat.locator('.helper-command code')).toHaveText(
    'claude mcp add --transport http --scope user slopless_cloud https://slopless.humanbuiltai.work/mcp',
  )
  await expect(chat.locator('.helper-command').getByRole('button')).toHaveText('Copy command')
  await chat.getByLabel('Your question').fill('banana weather tomorrow')
  await page.keyboard.press('Enter')
  await expect(chat.getByRole('link', { name: 'support' })).toHaveAttribute('href', '/support')

  await page
    .getByRole('button', { name: /^Directions/ })
    .first()
    .click()
  await expect(chat).toContainText('banana weather tomorrow')
  await button('Start a new chat').click()
  await expect(button('What is a Direction?')).toBeVisible()

  await button('Hide the paintbrush').click()
  await page.keyboard.press('Escape')
  await expect(chat).toBeHidden()
  await expect(button('Ask the paintbrush')).toBeFocused()
  await page.reload()
  await expect(page.locator('.helper-launcher.tucked')).toBeVisible()
  await expect(button('Ask the paintbrush').locator('.helper-ask')).toHaveText('?')
  await expect
    .poll(() =>
      page.locator('.helper-peek img').evaluate((el: HTMLImageElement) => el.naturalWidth),
    )
    .toBeGreaterThan(0)
  await expect(page.locator('.helper-figure img')).toHaveAttribute('src', '/paintbrush/head.webp')
})

test('a switch in settings removes the paintbrush and brings it back', async ({ page }) => {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const toggle = page.getByRole('switch', { name: 'Show the AI paintbrush' })
  const settings = async () => {
    await button('Workspace').click()
    await button('Workspace settings').click()
  }
  await expect(button('Ask the paintbrush')).toBeVisible()
  await settings()
  await expect(toggle).toBeChecked()
  await toggle.click()
  await expect(toggle).not.toBeChecked()
  await expect(page.locator('.helper-corner')).toHaveCount(0)

  await page.reload()
  await expect(button('Workspace')).toBeVisible()
  await expect(page.locator('.helper-corner')).toHaveCount(0)
  await settings()
  await expect(toggle).not.toBeChecked()
  await toggle.click()
  await button('Close').click()
  await expect(button('Ask the paintbrush')).toBeVisible()
})

test('a failed answer keeps the question, and model text cannot add markup or unsafe links', async ({
  page,
}) => {
  let fail = true
  await page.route('**/api/helper', (route) => {
    if (fail) {
      fail = false
      return route.fulfill({ status: 429, json: { error: 'Try again in a few minutes.' } })
    }
    return route.fulfill({
      contentType: 'text/plain',
      body: '<img src=x onerror=alert(1)> See [this](javascript:alert(1)) or [docs](/docs).\n\n1. **Open** it\n\n2. Run `/mcp`',
    })
  })
  await page.setViewportSize({ width: 390, height: 700 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Ask the paintbrush' }).click()
  const chat = page.getByRole('dialog', { name: 'Ask the paintbrush' })
  const input = chat.getByLabel('Your question')
  await input.fill('What is MCP?')
  await chat.getByRole('button', { name: 'Send' }).click()
  await expect(chat.getByRole('alert')).toHaveText('Try again in a few minutes.')
  await expect(input).toHaveValue('What is MCP?')
  await chat.getByRole('button', { name: 'Send' }).click()
  await expect(chat.locator('.helper-says ol li')).toHaveCount(2)
  await expect(chat.locator('.helper-says img')).toHaveCount(0)
  await expect(chat.getByRole('link')).toHaveCount(1)
  const box = (await chat.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(390)
})
