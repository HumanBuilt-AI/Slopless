import { test, expect } from '@playwright/test'
import { examples } from '../src/lib/examples'
import { initialSettings } from '../src/lib/directions'
import { showGradient } from '../src/app/background'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { ...examples(), settings: { ...initialSettings(), revision: 1 } } }),
  )
})

test('the background is one plain color while the gradient is switched off', async ({ page }) => {
  test.skip(showGradient, 'The gradient is on.')
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'All references' })).toBeVisible()
  await expect(page.locator('.backdrop')).toHaveCount(0)
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(20, 17, 15)')
})

test.describe('the moving gradient', () => {
  test.skip(!showGradient, 'The gradient is switched off in src/app/background.ts.')

  test('the background drifts, follows the mouse and holds still for reduced motion', async ({
    page,
  }) => {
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
          const vectors = gl.uniform4fv.bind(gl)
          gl.uniform4fv = (at: WebGLUniformLocation, values: Float32Array) => {
            // Four twirls of four numbers each. The mouse trail is longer.
            if (values.length === 16) (window as any).turned = values.some((value) => value !== 0)
            vectors(at, values)
          }
          const weights = gl.uniform1fv.bind(gl)
          gl.uniform1fv = (at: WebGLUniformLocation, values: Float32Array) => {
            ;(window as any).stirred = values.some((value) => value > 0)
            weights(at, values)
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
    const stirred = () => page.evaluate(() => (window as any).stirred as boolean)
    await page.mouse.move(400, 300)
    await page.mouse.move(800, 500, { steps: 12 })
    await expect.poll(stirred).toBe(true)
    await expect.poll(stirred).toBe(false)
    const turned = () => page.evaluate(() => (window as any).turned as boolean)
    await page.mouse.click(800, 700)
    await expect.poll(turned).toBe(true)
    await expect.poll(turned).toBe(false)

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.reload()
    await expect(page.locator('.backdrop canvas')).toHaveCSS('opacity', '1')
    await page.waitForTimeout(300)
    const still = await draws()
    await page.mouse.move(400, 300, { steps: 6 })
    await page.waitForTimeout(500)
    expect(await draws()).toBe(still)
  })

  test('a plain gradient stands in when the browser cannot draw the background', async ({
    page,
  }) => {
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
})
