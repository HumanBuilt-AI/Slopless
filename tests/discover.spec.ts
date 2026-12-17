import { test, expect } from '@playwright/test'
import { examples } from '../src/lib/examples'
import { initialSettings } from '../src/lib/directions'

test('For you ranks locally, lets me change directions, and prepares an attributed copy', async ({
  page,
}) => {
  const settings = initialSettings()
  settings.revision = 1
  settings.directions[0].prefer = 'Minimal'
  settings.directions.push({
    id: 'posters',
    name: 'Posters',
    prefer: 'Branding',
    avoid: '',
    picks: [],
  })
  const items = examples().references.map((r, i) => ({
    title: r.title,
    source: 'https://www.siteinspire.com/website/' + i + '-test',
    image: '?preview=' + r.example,
    tags: i === 0 ? ['Minimal', 'Typography'] : r.tags,
    author: 'Siteinspire',
    published: 1000 - i,
  }))
  const latest = {
    ...items[3],
    title: 'Latest',
    author: 'One Page Love',
    published: 9000,
    source: items[3].source + '-new',
  }
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const posts: string[] = []
  let loads = 0
  await page.route('**/api/library', (route) => {
    if (route.request().method() === 'POST') posts.push(route.request().url())
    return route.fulfill({ json: { ...examples(), settings } })
  })
  await page.route('**/api/library?feed', (route) => {
    loads++
    return route.fulfill({ json: { items: [latest, ...items], unavailable: [] } })
  })
  await page.route('**/api/library?preview=*', (route) =>
    route.fulfill({
      path:
        'public/examples/' + new URL(route.request().url()).searchParams.get('preview') + '.jpg',
      contentType: 'image/jpeg',
    }),
  )
  await page.goto('/')
  await button('Discover').click()
  const first = page.locator('.feed-gallery h3').first()
  await expect(first).toHaveText('Forma Studio')
  await expect(page.getByText('Siteinspire · Matches minimal')).toBeVisible()
  await expect(page.getByRole('link', { name: 'View source for Forma Studio' })).toHaveAttribute(
    'href',
    items[0].source,
  )
  const directions = page.getByLabel('Feed direction')
  await directions.selectOption('')
  await expect(first).toHaveText('Latest')
  await directions.selectOption('posters')
  await expect(first).toHaveText('Offset Festival')
  await page.getByLabel('Search inspiration').fill('typography')
  await expect(first).toHaveText('Forma Studio')
  await button('Add Forma Studio').click()
  await expect(page.getByLabel('Source URL')).toHaveValue(items[0].source)
  await expect(page.getByLabel('Tags', { exact: true })).toHaveValue('Minimal, Typography')
  await page.keyboard.press('Escape')
  expect(posts).toEqual([])
  expect(loads).toBe(1)
  await button('Clear search').click()
  await button('One Page Love').click()
  await expect(first).toHaveText('Latest')
  await expect(page.locator('.feed-gallery article')).toHaveCount(1)
  await page.getByLabel('Search inspiration').fill('Forma')
  await expect(page.getByText(/No matches/)).toBeVisible()
  await button('Siteinspire').click()
  await expect(first).toHaveText('Forma Studio')
  await button('Clear search').click()
  await button('All sites').click()
  await expect(page.locator('.feed-gallery article')).toHaveCount(items.length + 1)
  expect(loads).toBe(1)
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    for (const gallery of ['One Page Love', 'Awwwards', 'Siteinspire']) {
      await expect(button(gallery)).toBeInViewport()
    }
    await expect(button('Art Institute of Chicago')).toBeInViewport()
  }
  await button('Art Institute of Chicago').click()
  await expect(button('Search')).toBeDisabled()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('a feed outage leaves the other sources usable and a retry recovers', async ({ page }) => {
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { ...examples(), settings: { ...initialSettings(), revision: 1 } } }),
  )
  let requests = 0
  await page.route('**/api/library?feed', (route) =>
    ++requests === 1
      ? route.fulfill({ status: 502, json: { error: 'Feeds offline' } })
      : route.fulfill({
          json: {
            unavailable: ['Awwwards'],
            items: Array.from({ length: 13 }, (_, i) => ({
              title: 'Site ' + i,
              author: 'Siteinspire',
              tags: [],
              source: 'https://www.siteinspire.com/website/' + i + '-site',
              image: '?preview=' + i,
              published: i,
            })),
          },
        }),
  )
  await page.route('**/api/library?preview=*', (route) =>
    route.fulfill({ path: 'public/examples/wilder.jpg', contentType: 'image/jpeg' }),
  )
  await page.goto('/')
  await page.getByRole('button', { name: 'Discover' }).click()
  await expect(page.locator('.discover').getByRole('alert')).toContainText('Feeds offline')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText(/Temporarily unavailable/)).toContainText('Awwwards')
  await expect(page.locator('.feed-gallery article')).toHaveCount(12)
  await page.getByRole('button', { name: 'Show more designs' }).click()
  await expect(page.locator('.feed-gallery article')).toHaveCount(13)
  await page.getByRole('button', { name: 'Starter designs' }).click()
  await expect(page.getByRole('button', { name: 'Add Forma Studio' })).toBeEnabled()
})
