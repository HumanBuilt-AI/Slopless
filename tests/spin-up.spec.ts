import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { zipSync } from 'fflate'
import { examples } from '../src/lib/examples'
import { initialSettings, type Settings } from '../src/lib/directions'
import type { Reference } from '../src/lib/model'

const measured =
  'Square composition with a midtone base and a colorful palette. 17% light areas and 12% dark areas.'
const described: Record<string, string> = {
  forma:
    'Composition: The studio name runs the full width above one photograph.\nType: Heavy, tightly set grotesque capitals.\nColor: Black type on warm paper, no accent.\nMood: Confident and quiet.\nWorth borrowing: The wordmark used as architecture.',
  wilder:
    'Composition: A centered title sits high over an open hillside.\nLight: Low evening sun rakes across the grass.\nType: Soft old-style serif with loose spacing.\nColor: Moss greens with a cream title.\nMood: Unhurried and outdoors.\nWorth borrowing: Tiny tracked labels at the corners.',
  offset:
    'Composition: Stacked lines of type lean on one radial shape.\nMaterials: Flat ink with visible overprint.\nType: Compressed bold capitals.\nColor: Black on saturated orange.\nMood: Loud and rhythmic.\nWorth borrowing: One gesture repeated until it becomes a pattern.',
}
async function serve(page: Page) {
  const library = examples()
  const state = {
    projects: library.projects,
    references: library.references.map((r): Reference => ({
      ...r,
      description: described[r.example!] ?? r.description,
    })),
    settings: { ...initialSettings(), revision: 1 } as Settings,
    describes: [] as string[],
  }
  await page.route('**/api/library**', async (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      if (request.url().includes('?image='))
        return route.fulfill({ path: 'public/examples/tidal.jpg' })
      return route.fulfill({ json: { ...state, vision: true } })
    }
    if (request.headers()['content-type']?.startsWith('multipart')) {
      const body = request.postDataBuffer()!.toString('latin1')
      const title = /name="title"\r\n\r\n(.+)\r\n/.exec(body)![1]
      const ref: Reference = {
        ...library.references[0],
        id: 'new-' + title,
        example: undefined,
        project: /name="project"\r\n\r\n(.+)\r\n/.exec(body)![1],
        title,
        note: '',
        description: measured,
        method: 'local',
        colors: ['#0B3B45', '#F2EDE4'],
      }
      state.references.unshift(ref)
      return route.fulfill({ json: ref })
    }
    const body = request.postDataJSON()
    if (body.action === 'describe') {
      state.describes.push(body.id)
      const ref = state.references.find((r) => r.id === body.id)!
      ref.description = 'Type: Pale headline over dark water.'
      return route.fulfill({ json: ref })
    }
    expect(body.action).toBe('directions')
    state.settings = { ...body.settings, revision: body.settings.revision + 1 }
    return route.fulfill({ json: state.settings })
  })
  return state
}
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })

test('a project becomes a profile from only the lines that were checked', async ({ page }) => {
  const state = await serve(page)
  await page.goto('/')
  await button(page, /^Open Studio site/).click()
  await button(page, 'Spin up a profile from these references').click()
  await expect(page.getByRole('heading', { name: 'Check what applies.' })).toBeVisible()
  await expect(button(page, 'Spin up a profile')).toBeDisabled()
  await button(page, /^Type/).click()
  await page.getByLabel(/Heavy, tightly set grotesque/).check()
  await page.getByLabel(/Compressed bold capitals/).check()
  await button(page, /^Color/).click()
  await page.getByLabel(/Black on saturated orange/).check()
  await expect(page.locator('.selection-count')).toContainText('3 checked')
  await expect(button(page, /^Type/)).toContainText('2')
  await page.screenshot({ path: 'test-results/spin-up-check.png' })
  // Changing the images keeps the checks that still have one behind them.
  await button(page, /references · Change$/).click()
  await page.screenshot({ path: 'test-results/spin-up-choose.png' })
  await button(page, 'Select Forma Studio').click()
  await button(page, 'Continue').click()
  await expect(page.locator('.selection-count')).toContainText('2 checked')
  await button(page, 'Spin up a profile').click()

  await expect(page.getByLabel('Profile name')).toHaveValue('Studio site')
  await expect(page.locator('.learned-lines .evidence li')).toHaveCount(2)
  await expect(page.getByLabel('Use it for Studio site')).toBeChecked()
  await page.screenshot({ path: 'test-results/spin-up-name.png', fullPage: true })
  await button(page, 'Change what’s checked').click()
  await button(page, 'Spin up a profile').click()
  await page.getByLabel('Profile name').fill('Loud print')
  await button(page, 'Save profile').click()
  await expect(page.getByRole('status')).toContainText('Profile saved')
  await expect(page.getByLabel('Design direction').locator('option:checked')).toHaveText(
    'Loud print',
  )
  const [, saved] = state.settings.directions
  expect(saved.learned).toEqual([
    { part: 'Color', text: 'Black on saturated orange.', from: ['example-offset'] },
    { part: 'Type', text: 'Compressed bold capitals.', from: ['example-offset'] },
  ])
  expect(saved.picks).toEqual([{ id: 'example-offset', focus: ['Typography', 'Color'] }])

  await page.getByRole('navigation').getByText('Directions').click()
  const card = page.locator('.direction-list article').filter({ hasText: 'Loud print' })
  await card.getByText('2 lines from your references').click()
  await expect(card.getByRole('img', { name: 'Offset Festival' }).last()).toBeVisible()
  await page.screenshot({ path: 'test-results/spin-up-directions.png' })
})

test('a .zip of images can be saved, described and spun up on a phone', async ({ page }) => {
  const state = await serve(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await page.getByRole('dialog').getByText('Directions').click()
  await button(page, 'Spin up a profile').click()
  const jpg = new Uint8Array(readFileSync('public/examples/tidal.jpg'))
  const zip = zipSync({
    'Board/wave.jpg': jpg,
    'Board/deep/shore.jpg': jpg,
    '__MACOSX/Board/._wave.jpg': jpg,
    'Board/.DS_Store': new Uint8Array([1]),
    'Board/readme.txt': new Uint8Array([1]),
  })
  const input = page.locator('.bring input').last()
  await input.setInputFiles({
    name: 'bad.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from('no'),
  })
  await expect(page.getByRole('alert').filter({ hasText: 'could not be opened' })).toBeVisible()
  await input.setInputFiles({
    name: 'Board.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(zip),
  })
  await expect(page.getByRole('dialog')).toContainText('2 files selected')
  await button(page, 'Save 2 references').click()
  await expect(page.locator('.selection-count')).toHaveText('2 selected')
  await page.screenshot({ path: 'test-results/spin-up-phone-choose.png' })
  await button(page, 'Continue').click()
  await expect(page.getByLabel(/A palette of #0B3B45/).first()).toBeVisible()
  await button(page, 'Describe 2 images').click()
  await button(page, /^Type/).click()
  await page
    .getByLabel(/Pale headline over dark water/)
    .first()
    .check()
  expect(state.describes.sort()).toEqual(['new-shore', 'new-wave'])
  await expect(button(page, /^Describe/)).toHaveCount(0)
  await page.screenshot({ path: 'test-results/spin-up-phone-check.png' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await button(page, 'Spin up a profile').click()
  await page.getByLabel('Profile name').fill('Water')
  await page.screenshot({ path: 'test-results/spin-up-phone-name.png', fullPage: true })
  await button(page, 'Save profile').click()
  await expect(page.locator('.direction-list')).toContainText('Water')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await page.screenshot({ path: 'test-results/spin-up-phone-directions.png', fullPage: true })
})
