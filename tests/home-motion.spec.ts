import { test, expect } from '@playwright/test'
import { examples } from '../src/lib/examples'
import { initialSettings } from '../src/lib/directions'

test('a reference lights the logo and reveals its matching instruction every three seconds', async ({
  page,
}) => {
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { ...examples(), settings: initialSettings() } }),
  )
  await page.goto('/?splash=transform')
  const stage = page.locator('.transform-stage')
  await page.getByRole('button', { name: 'Pause animation' }).click()
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 })
    const frames = await stage.evaluate((el) => {
      const animations = el.getAnimations({ subtree: true })
      const seek = (ms: number) => {
        for (const a of animations) a.currentTime = ms
      }
      return Array.from({ length: 12 }, (_, i) => {
        const t = 2000 + i * 3000
        const img = el.querySelectorAll('img')[i]
        const glow = el.querySelectorAll('.transform-axis span')[i]
        const line = el.querySelectorAll('li')[i % 3].querySelectorAll('span')[Math.floor(i / 3)]
        seek(t - 800)
        const front = getComputedStyle(img).zIndex
        seek(t)
        const lit = Number(getComputedStyle(glow).opacity)
        seek(t + 900)
        const visible = Array.from(el.querySelectorAll('li span')).filter(
          (span) => Number(getComputedStyle(span).opacity) > 0.9,
        )
        return {
          front,
          lit,
          count: visible.length,
          match:
            visible.includes(line) &&
            getComputedStyle(glow).boxShadow.includes(getComputedStyle(line).backgroundColor),
          fits: visible.every(
            (span) => span.getBoundingClientRect().right <= el.getBoundingClientRect().right + 1,
          ),
        }
      })
    })
    for (const frame of frames)
      expect(frame).toEqual({ front: '2', lit: 0.95, count: 3, match: true, fits: true })
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(stage.locator('li span:visible')).toHaveCount(3)
  await expect(stage.locator('img:visible')).toHaveCount(3)
  await expect(stage.locator('button')).toBeHidden()
})
