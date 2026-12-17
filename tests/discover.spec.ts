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
  await page.screenshot({ path: 'test-results/discover-web.jpg', quality: 90 })
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await expect(page.getByRole('button', { name: 'Paste image' })).toBeInViewport()
    if (width === 390)
      await page.screenshot({ path: 'test-results/discover-phone.jpg', quality: 90 })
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
  await page.getByRole('button', { name: 'Art Institute of Chicago' }).click()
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
