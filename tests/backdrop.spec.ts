import { test, expect } from '@playwright/test'
import { examples } from '../src/lib/examples'
import { initialSettings } from '../src/lib/directions'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { ...examples(), settings: { ...initialSettings(), revision: 1 } } }),
  )
})

test('the background drifts, and holds still for reduced motion', async ({ page }) => {
  // Count what is drawn to the background canvas.
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: any[]) {
      const gl = (get as any).apply(this, args)
      if (gl && args[0] === 'webgl2' && this.closest('.backdrop')) {
        const draw = gl.drawArrays.bind(gl)
        gl.drawArrays = (...a: [number, number, number]) => {
          ;(window as any).draws = ((window as any).draws || 0) + 1
          draw(...a)
        }
      }
      return gl
    } as any
  })
  const draws = () => page.evaluate(() => (window as any).draws as number)
  await page.goto('/')
  await expect(page.locator('.backdrop canvas')).toHaveCSS('opacity', '1')
  const before = await draws()
  await expect.poll(draws).toBeGreaterThan(before + 4)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await expect(page.locator('.backdrop canvas')).toHaveCSS('opacity', '1')
  await page.waitForTimeout(300)
  const still = await draws()
  await page.waitForTimeout(500)
  expect(await draws()).toBe(still)
})

test('a plain gradient stands in when the browser cannot draw the background', async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: any[]) {
      return String(args[0]).startsWith('webgl') ? null : (get as any).apply(this, args)
    } as any
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'All references' })).toBeVisible()
  await expect(page.locator('.backdrop canvas')).toHaveCSS('opacity', '0')
  await expect(page.locator('.backdrop')).toHaveCSS('background-image', /linear-gradient/)
})
