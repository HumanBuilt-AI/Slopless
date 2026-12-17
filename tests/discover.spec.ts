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

test('web search links open separately and carry only the typed search', async ({ page }) => {
  const link = (name: string) => page.getByRole('link', { name, exact: true })
  const search = page.getByLabel('Search inspiration')
  await expect(link('Mobbin')).toHaveAttribute('href', 'https://mobbin.com/explore/mobile/screens')
  await expect(link('Cosmos')).toHaveAttribute('href', 'https://www.cosmos.so/explore/ui-ux')
  await expect(link('Google Images')).toHaveAttribute('href', 'https://images.google.com/')
  await expect(page.getByText(/Awwwards|Siteinspire|One Page Love/)).toHaveCount(0)
  const term = 'UI & type / café #3'
  await search.fill(term)
  const url = async (name: string) => new URL((await link(name).getAttribute('href'))!)
  expect((await url('Google Images')).searchParams.get('q')).toBe(term)
  expect((await url('Google Images')).searchParams.get('udm')).toBe('2')
  expect((await url('Mobbin')).searchParams.get('q')).toBe('site:mobbin.com/explore/ ' + term)
  expect((await url('Cosmos')).href).toBe(
    'https://www.cosmos.so/search/elements/' + encodeURIComponent(term),
  )
  for (const name of ['Google Images', 'Mobbin', 'Cosmos']) {
    await expect(link(name)).toHaveAttribute('target', '_blank')
    await expect(link(name)).toHaveAttribute('rel', 'noreferrer')
  }
  await search.fill('Music player controls')
  await page.screenshot({ path: 'test-results/discover-web.jpg', quality: 90 })
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await expect(page.getByRole('button', { name: 'Paste image' })).toBeInViewport()
    if (width === 390)
      await page.screenshot({ path: 'test-results/discover-phone.jpg', quality: 90 })
  }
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
