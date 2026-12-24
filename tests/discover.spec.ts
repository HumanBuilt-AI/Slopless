import { test, expect } from '@playwright/test'
import { examples } from '../src/lib/examples'
import { initialSettings } from '../src/lib/directions'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { ...examples(), settings: { ...initialSettings(), revision: 1 } } }),
  )
  await page.goto('/')
  await page.getByRole('button', { name: 'Discover', exact: true }).click()
})

test('search, preview and add without leaving Discover', async ({ page }) => {
  const searches: unknown[] = []
  await page.route('**/api/library?images', (route) => {
    searches.push(route.request().postDataJSON())
    return route.fulfill({
      json: [
        {
          title: 'Music player',
          author: 'mobbin.com',
          image: '?webPreview=test',
          source: 'https://mobbin.com/example',
        },
      ],
    })
  })
  await page.route('**/api/library?webPreview=test', (route) =>
    route.fulfill({ path: 'public/examples/forma.jpg', contentType: 'image/jpeg' }),
  )
  await page.getByRole('button', { name: 'Mobbin' }).click()
  const search = page.getByLabel('Search inspiration')
  await search.fill('Music player controls')
  await page.screenshot({
    path: 'test-results/discover-web.jpg',
    quality: 90,
    animations: 'disabled',
  })
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    const bar = page.getByRole('group', { name: 'Discover sources' })
    expect(await bar.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await expect(page.getByRole('button', { name: 'Paste image' })).toBeInViewport()
    if (width === 390)
      await page.screenshot({
        path: 'test-results/discover-phone.jpg',
        quality: 90,
        animations: 'disabled',
      })
  }
  expect(searches).toEqual([])
  await search.press('Enter')
  await page.getByRole('button', { name: 'Preview Music player' }).click()
  await page.getByRole('button', { name: 'Add preview' }).click()
  await expect(page.getByLabel('Source URL')).toHaveValue('https://mobbin.com/example')
  await expect(page.getByAltText('Selected screenshot')).toBeVisible()
  expect(searches).toEqual([{ query: 'Music player controls', scope: 'Mobbin' }])
  await page.getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('button', { name: 'Cosmos' }).click()
  await expect(page.getByRole('button', { name: 'Preview Music player' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Art Institute' }).click()
  await expect(search).toHaveValue('Music player controls')
  await page.getByRole('button', { name: 'For You' }).click()
  await expect(search).toHaveValue('Music player controls')
  await page.getByRole('button', { name: 'Mobbin' }).click()
  await expect(page.getByRole('button', { name: 'Preview Music player' })).toBeEnabled()
  expect(searches).toHaveLength(1)
  await page.getByRole('button', { name: 'About this source' }).click()
  await expect(page.getByRole('tooltip')).toContainText('public Mobbin')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('tooltip')).toBeHidden()
  await search.clear()
  await page.getByRole('button', { name: 'Art Institute' }).click()
  await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeDisabled()
})

test('clipboard access is explicit, handles denial and opens an unsaved review with attribution', async ({
  page,
}) => {
  const posts: string[] = []
  page.on('request', (r) => {
    if (r.method() === 'POST') posts.push(r.url())
  })
  const paste = page.getByRole('button', { name: 'Paste image' })
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        read: async () => {
          throw Error('denied')
        },
      },
    }),
  )
  await paste.click()
  await expect(page.getByText(/Ctrl\+V/)).toBeVisible()
  await page.getByLabel('Search inspiration').fill('Test reference')
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        read: async () => [
          {
            types: ['image/jpeg'],
            getType: async () => (await fetch('/examples/forma.jpg')).blob(),
          },
        ],
      },
    }),
  )
  await paste.click()
  await expect(page.getByAltText('Selected screenshot')).toBeVisible()
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Test reference')
  await expect(page.getByLabel('Source URL')).toBeVisible()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await page.evaluate(async () => {
    const data = new DataTransfer()
    data.items.add(
      new File([await (await fetch('/examples/forma.jpg')).blob()], 'Keyboard.jpg', {
        type: 'image/jpeg',
      }),
    )
    window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data }))
  })
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Keyboard')
  await expect(page.getByLabel('Source URL')).toBeVisible()
  expect(posts).toEqual([])
})

test('one source bar defaults to Google and ranks local suggestions with reduced motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const bar = page.getByRole('group', { name: 'Discover sources' })
  await expect(bar.getByRole('button')).toHaveText([
    'Google Images',
    'Mobbin',
    'Cosmos',
    'Art Institute',
    'For You',
  ])
  await expect(bar.getByRole('button', { pressed: true })).toHaveText('Google Images')
  await bar.getByText('For You').click()
  await expect(page.locator('.discover .caption h3').first()).toHaveText('Wildland Journal')
  expect(await bar.evaluate((el) => getComputedStyle(el, '::before').transitionDuration)).toBe('0s')
})

test('logo returns to the splash with motion controls and a classic view', async ({ page }) => {
  await page.getByRole('button', { name: 'Slopless home' }).click()
  await page.getByRole('button', { name: 'Pause animation' }).click()
  await expect(page.locator('.reference-stream img').first()).toHaveCSS(
    'animation-play-state',
    'paused',
  )
  await page.screenshot({ path: 'test-results/transform.jpg' })
  await page.getByRole('button', { name: 'Play animation' }).click()
  await page.getByRole('button', { name: 'Skip to library' }).click()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByRole('button', { name: 'Slopless home' }).click()
  await expect(page.locator('.reference-stream img').first()).toHaveCSS('animation-name', 'none')
  await expect(page.getByRole('button', { name: 'Get started' })).toBeInViewport()
  await page.screenshot({ path: 'test-results/transform-phone.jpg' })
  await page.goto('/?splash=classic')
  await expect(page.locator('.fan')).toBeVisible()
  await expect(page.locator('.reference-stream')).toHaveCount(0)
})

test('save controls stay above long image results and follow scrolling', async ({ page }) => {
  await page.route('**/api/library?images', (route) =>
    route.fulfill({
      json: Array.from({ length: 24 }, (_, i) => ({
        image: '?webPreview=' + i,
        source: 'https://example.org',
        title: 'Example ' + i,
        author: 'Example',
      })),
    }),
  )
  await page.route('**/api/library?webPreview=*', (route) =>
    route.fulfill({ path: 'public/examples/forma.jpg', contentType: 'image/jpeg' }),
  )
  await page.getByLabel('Search inspiration').fill('architecture')
  await page.getByLabel('Search inspiration').press('Enter')
  await expect(page.locator('.capture.compact')).toBeVisible()
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 720 })
    await page.evaluate(() => window.scrollTo(0, 0))
    const capture = page.getByRole('region', { name: 'Save a reference' })
    await expect(capture).toBeInViewport()
    expect((await capture.boundingBox())!.height).toBeLessThan(65)
    await page.evaluate(() => window.scrollTo(0, 800))
    await expect(page.getByRole('button', { name: 'Paste image' })).toBeInViewport()
    await expect(page.getByRole('button', { name: /choose file/i })).toBeInViewport()
    if (width === 390) await page.screenshot({ path: 'test-results/sticky.jpg' })
  }
})

const restingPill = (node: HTMLElement) => {
  const pill = getComputedStyle(node, '::before')
  const selected = node.querySelector<HTMLElement>('[aria-pressed=true]')!
  return (
    pill.visibility === 'visible' &&
    parseFloat(pill.left) === selected.offsetLeft &&
    Math.abs(parseFloat(pill.width) - selected.offsetWidth) < 1
  )
}

test('the source pill breaks into drops and settles on the latest choice', async ({ page }) => {
  const bar = page.getByRole('group', { name: 'Discover sources' })
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 720 })
    const overflow = await bar.evaluate((node) => {
      // Change direction mid-flight, then read the page while drops are in the air.
      for (const name of ['For You', 'Cosmos', 'Art Institute'])
        node.querySelector<HTMLElement>('button[aria-label="' + name + '"]')!.click()
      return new Promise<number>((resolve) =>
        setTimeout(() => {
          if (!node.hasAttribute('data-gooey')) throw new Error('No drops in flight')
          resolve(document.documentElement.scrollWidth - innerWidth)
        }, 100),
      )
    })
    expect(overflow).toBeLessThanOrEqual(0)
    await expect(bar).not.toHaveAttribute('data-gooey')
    await expect.poll(() => bar.evaluate(restingPill)).toBe(true)
    await expect(bar.getByRole('button', { name: 'Art Institute' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await bar.getByRole('button', { name: 'Google Images' }).click()
    await expect(bar).not.toHaveAttribute('data-gooey')
  }
})

test('the source pill glides without WebGL and jumps with reduced motion', async ({ page }) => {
  const bar = page.getByRole('group', { name: 'Discover sources' })
  await page.evaluate(() => {
    HTMLCanvasElement.prototype.getContext = () => null
  })
  await bar.getByRole('button', { name: 'Cosmos' }).click()
  await expect(bar).not.toHaveAttribute('data-gooey')
  await expect.poll(() => bar.evaluate(restingPill)).toBe(true)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await bar.getByRole('button', { name: 'For You' }).click()
  expect(await bar.evaluate(restingPill)).toBe(true)
})

test('hover and keyboard focus leave the source unchanged until activation', async ({ page }) => {
  const bar = page.getByRole('group', { name: 'Discover sources' })
  const google = bar.getByRole('button', { name: 'Google Images' })
  await bar.getByRole('button', { name: 'Cosmos' }).hover()
  await expect(google).toHaveAttribute('aria-pressed', 'true')
  await google.focus()
  await page.keyboard.press('Tab')
  const mobbin = bar.getByRole('button', { name: 'Mobbin' })
  await expect(mobbin).toBeFocused()
  await expect(google).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Enter')
  await expect(mobbin).toHaveAttribute('aria-pressed', 'true')
})
