import { test, expect } from '@playwright/test'

for (const width of [320, 390, 1440]) {
  test('public connector pages at ' + width, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 844 })
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    for (const [path, title] of [
      ['docs', 'Use Slopless with Claude'],
      ['privacy', 'Privacy policy'],
      ['support', 'Slopless support'],
    ]) {
      const response = await page.goto('/' + path)
      expect(response?.status()).toBe(200)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
      await expect(page.locator('footer')).toContainText('HumanBuilt AI')
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
      if (path !== 'docs') {
        await expect(
          page.getByRole('link', { name: 'slopless@humanbuiltai.work' }),
        ).toHaveAttribute('href', 'mailto:slopless@humanbuiltai.work')
      }
      if (path === 'docs') {
        await expect(page.locator('dt')).toHaveCount(5)
        const copy = page.getByRole('button', { name: 'Copy URL' })
        await page.getByRole('link', { name: 'Claude Connectors' }).focus()
        await page.keyboard.press('Tab')
        await expect(copy).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible()
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
          'https://slopless.humanbuiltai.work/mcp',
        )
      }
      await page.evaluate(() => window.scrollTo(0, 0))
      if (process.env.HELP_PREVIEW)
        await page.screenshot({ path: process.env.HELP_PREVIEW + '/' + path + width + '.png' })
    }
  })
}
