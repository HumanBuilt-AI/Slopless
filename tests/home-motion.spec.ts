import { test, expect } from '@playwright/test'
import { examples } from '../src/lib/examples'
import { initialSettings } from '../src/lib/directions'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { ...examples(), settings: initialSettings() } }),
  )
})

test('phone cards keep their size and previews when downloads stall or fail', async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 813 })
  const { promise, resolve } = Promise.withResolvers<void>()
  await page.route('**/*', async (route) => {
    if (route.request().resourceType() !== 'image') return route.fallback()
    await promise
    await route.abort()
  })
  await page.goto('/?splash=transform', { waitUntil: 'domcontentloaded' })
  const cards = page.locator('.reference-stream img')
  const sizes = () =>
    cards.evaluateAll((images: HTMLImageElement[]) =>
      images.map((img) => [img.offsetWidth, img.offsetHeight]),
    )
  await expect(cards).toHaveCount(12)
  const pending = await sizes()
  resolve()
  for (const [width, height] of pending) {
    expect(width).toBeGreaterThan(0)
    expect(Math.abs(height - width * 0.7)).toBeLessThan(1)
  }
  await expect
    .poll(() =>
      cards.evaluateAll((images: HTMLImageElement[]) =>
        images.every((img) => img.currentSrc.startsWith('data:image/') && img.naturalWidth > 0),
      ),
    )
    .toBe(true)
  expect(await sizes()).toEqual(pending)
})

test('a reference lights the logo and reveals its matching instruction every three seconds', async ({
  page,
}) => {
  await page.goto('/?splash=transform')
  const stage = page.locator('.transform-stage')
  await page.getByRole('button', { name: 'Pause animation' }).click()
  await expect
    .poll(() =>
      stage
        .locator('.reference-stream img')
        .evaluateAll((images: HTMLImageElement[]) =>
          images.every((img) => img.naturalWidth > 0 && !img.currentSrc.startsWith('data:')),
        ),
    )
    .toBe(true)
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
