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
  await expect(cards).toHaveCount(4)
  const pending = await sizes()
  resolve()
  for (const [width, height] of pending) {
    expect(width).toBeGreaterThan(0)
    expect(Math.abs(height - width * 0.7)).toBeLessThan(1.5)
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

test('the paintbrush leaves three notes beside each reference', async ({ page }) => {
  test.slow() // Steps through about 40 seconds of animation frame by frame.
  await page.clock.install()
  await page.goto('/?splash=transform')
  const stage = page.locator('.transform-stage')
  const brush = stage.locator('.intro-brush')
  await expect(stage).toBeVisible()
  // The scene starts once the paintbrush has loaded.
  const resting = await brush.getAttribute('style')
  await expect
    .poll(async () => {
      await page.clock.runFor(100)
      return brush.getAttribute('style')
    })
    .not.toBe(resting)
  const seen: string[][] = []
  for (let i = 0; i < 4; i++) {
    await page.clock.runFor(i ? 8400 : 6000)
    const scene = await stage.evaluate((el) => {
      const cards = Array.from(el.querySelectorAll<HTMLImageElement>('.reference-stream img'))
      const notes = Array.from(el.querySelectorAll('li')).filter(
        (note) => getComputedStyle(note).visibility === 'visible',
      )
      const front = cards.reduce((a, b) => (a.style.zIndex > b.style.zIndex ? a : b))
      return {
        front: cards.indexOf(front),
        notes: notes.map((note) => note.textContent!),
        fits: notes.every((note) => {
          const text = note.querySelector('span')!
          return (
            text.scrollWidth <= text.clientWidth &&
            note.getBoundingClientRect().right <= document.documentElement.clientWidth
          )
        }),
      }
    })
    expect(scene).toMatchObject({ front: i, fits: true })
    expect(scene.notes).toHaveLength(3)
    seen.push(scene.notes)
  }
  expect(seen[0]).toContain('Let one huge word lead')
  expect(new Set(seen.flat()).size).toBe(12)

  // Partway through a stroke the paintbrush reaches past the right edge of the window.
  await page.clock.runFor(4500)
  expect(
    await page.evaluate(() => {
      window.scrollTo(500, 0)
      return window.scrollX
    }),
  ).toBe(0)

  await page.getByRole('button', { name: 'Pause animation' }).click()
  const paused = await brush.getAttribute('style')
  await page.clock.runFor(3000)
  expect(await brush.getAttribute('style')).toBe(paused)
  await page.getByRole('button', { name: 'Play animation' }).click()
  await page.clock.runFor(3000)
  expect(await brush.getAttribute('style')).not.toBe(paused)
})

test('reduced motion shows one finished reference that stays still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/?splash=transform')
    const stage = page.locator('.transform-stage')
    await expect(stage.locator('li:visible')).toHaveText([
      'Let one huge word lead',
      'Keep photos black and white',
      'Tuck details in a corner',
    ])
    await expect(stage.locator('button')).toBeHidden()
    await expect(stage).toBeInViewport({ ratio: 1 })
    const still = await stage.locator('.intro-brush').getAttribute('style')
    await page.waitForTimeout(500)
    expect(await stage.locator('.intro-brush').getAttribute('style')).toBe(still)
  }
})
