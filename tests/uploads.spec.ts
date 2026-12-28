import { expect, test, type Page } from '@playwright/test'
import { copyFileSync } from 'node:fs'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function project(page: Page, name: string) {
  await page.goto('/')
  await page.getByText('Skip to library').click()
  await button(page, 'New project').click()
  await page.getByLabel('Project name').fill(name)
  await button(page, 'Create project').click()
  await button(page, 'Add reference').first().click()
}

// Later tests share this server's library and expect only its starter content.
test.afterEach(async ({ request }) => {
  const headers = { 'X-Slopless': '1' }
  const { projects, references } = await (await request.get('/api/library', { headers })).json()
  for (const project of ['Characters', 'Motion'].filter((name) => projects.includes(name))) {
    const confirmedIds = references
      .filter((r: { project: string }) => r.project === project)
      .map((r: { id: string }) => r.id)
    const mode = confirmedIds.length ? 'purge' : 'empty'
    const res = await request.post('/api/library', {
      headers,
      data: {
        action: 'delete-project',
        project,
        mode,
        ...(confirmedIds.length && { confirmedIds }),
      },
    })
    expect(res.ok()).toBe(true)
  }
})

test('a repeated file name is skipped in its project and allowed in another', async ({
  page,
}, info) => {
  await project(page, 'Characters')
  const picker = page.getByLabel('Choose screenshot')
  await picker.setInputFiles('public/examples/forma.jpg')
  await page.getByLabel('Title', { exact: true }).fill('The hero')
  await button(page, 'Save reference').click()
  await expect(button(page, 'Open The hero')).toBeVisible()

  await button(page, 'Add reference').first().click()
  await picker.setInputFiles('public/examples/forma.jpg')
  await expect(page.locator('dialog').getByRole('alert')).toHaveText(
    'Skipped forma.jpg. It’s already in Characters.',
  )
  await expect(button(page, 'Save reference')).toBeDisabled()
  await page.locator('dialog select').selectOption('Studio site')
  await expect(page.locator('dialog').getByRole('alert')).toHaveCount(0)
  await expect(button(page, 'Save reference')).toBeEnabled()
  await page.locator('dialog select').selectOption('Characters')

  const shouted = info.outputPath('FORMA.JPG')
  copyFileSync('public/examples/forma.jpg', shouted)
  await picker.setInputFiles([shouted, 'public/examples/wilder.jpg', 'public/examples/offset.jpg'])
  await expect(page.locator('dialog').getByRole('alert')).toContainText('Skipped FORMA.JPG')
  await expect(page.getByText('2 files selected')).toBeVisible()
  await page.screenshot({ path: info.outputPath('skipped.png') })
  await button(page, 'Save 2 references').click()
  await expect(page.locator('.library-grid article')).toHaveCount(3)

  // A different picture can share a name.
  await button(page, 'Add reference').first().click()
  await picker.setInputFiles('public/examples/forma.jpg')
  await button(page, 'Add anyway').click()
  await button(page, 'Save reference').click()
  await expect(page.locator('.library-grid article')).toHaveCount(4)

  // A second tab with an old library still cannot save the file twice.
  const again = await page.evaluate(async () => {
    const data = new FormData()
    data.set('image', await (await fetch('/examples/forma.jpg')).blob(), 'forma.jpg')
    data.set('file', 'forma.jpg')
    data.set('title', 'Copy')
    data.set('project', 'Characters')
    const res = await fetch('/api/library', {
      method: 'POST',
      headers: { 'X-Slopless': '1' },
      body: data,
    })
    return { status: res.status, body: await res.json() }
  })
  expect(again).toEqual({ status: 409, body: { error: 'forma.jpg is already in Characters.' } })
})

test('MP4 and GIF files save with a still and play when opened', async ({ page }, info) => {
  await project(page, 'Motion')
  const picker = page.getByLabel('Choose screenshot')
  await picker.setInputFiles('tests/fixtures/long.mp4')
  await button(page, 'Save reference').click()
  await expect(page.locator('dialog').getByRole('alert')).toHaveText(
    'This video is 130 seconds long. Choose one up to 2 minutes.',
  )

  await picker.setInputFiles('tests/fixtures/clip.mp4')
  await expect(page.getByLabel('Selected video')).toBeVisible()
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('clip')
  await page.screenshot({ path: info.outputPath('add-video.png') })
  await button(page, 'Save reference').click()
  const card = page.locator('.library-grid article').filter({ hasText: 'Video' })
  await expect(card.getByRole('img')).toHaveJSProperty('naturalWidth', 320)

  await button(page, 'Add reference').first().click()
  await picker.setInputFiles('tests/fixtures/minute.mp4')
  await button(page, 'Save reference').click()
  await expect(button(page, 'Open minute')).toBeVisible()
  // Some browsers report an unknown length as Infinity.
  await page.evaluate(() =>
    Object.defineProperty(HTMLMediaElement.prototype, 'duration', {
      configurable: true,
      get: () => Infinity,
    }),
  )
  await button(page, 'Add reference').first().click()
  await picker.setInputFiles('tests/fixtures/long.mp4')
  await button(page, 'Save reference').click()
  await expect(button(page, 'Open long')).toBeVisible()

  // The same name with another extension is a different file.
  await button(page, 'Add reference').first().click()
  await picker.setInputFiles('tests/fixtures/clip.gif')
  await page.getByLabel('Title', { exact: true }).fill('Orange loop')
  await button(page, 'Save reference').click()
  await expect(page.locator('.clip-tag')).toHaveText(['GIF', 'Video', 'Video', 'Video'])
  await page.screenshot({ path: info.outputPath('library.png') })

  await button(page, 'Open clip').click()
  const video = page.locator('dialog video')
  await expect(video).toBeVisible()
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0)
  await expect(video).toHaveJSProperty('videoWidth', 320)
  await page.screenshot({ path: info.outputPath('playing.png') })
  await button(page, 'Cancel').click()

  await button(page, 'Open Orange loop').click()
  // The still's address can expire mid-check, when the GIF replaces it.
  const type = () =>
    page
      .locator('dialog .fullimage img')
      .evaluate(async (img: HTMLImageElement) => (await (await fetch(img.src)).blob()).type)
      .catch(() => '')
  await expect.poll(type).toBe('image/gif')
  await button(page, 'Delete reference').click()
  await button(page, 'Delete').click()
  await expect(page.locator('.clip-tag')).toHaveText(['Video', 'Video', 'Video'])
})

test('standalone SVG logos survive a private upload, while active markup is refused', async ({
  page,
}) => {
  const headers = { 'X-Slopless': '1' }
  const projectName = 'Characters'
  expect(
    (
      await page.request.post('/api/library', {
        headers,
        data: { action: 'project', name: projectName },
      })
    ).ok(),
  ).toBe(true)
  const svg = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80"><rect width="60" height="60" fill="#222"/></svg>',
  )
  const save = (buffer: Buffer) =>
    page.request.post('/api/library', {
      headers,
      multipart: {
        project: projectName,
        title: 'Official symbol',
        logo: 'true',
        logoVariant: 'Mark',
        image: { name: 'Symbol.svg', mimeType: 'image/svg+xml', buffer },
      },
    })
  const invalid = await save(
    Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><style>rect {fill:red}</style></svg>'),
  )
  expect(invalid.status()).toBe(422)
  const saved = await save(svg)
  expect(saved.ok()).toBe(true)
  const ref = await saved.json()
  expect(ref).toMatchObject({ logo: true, logoVariant: 'Mark', original: 'svg' })
  const result = await page.request.get(
    '/api/library?asset=' + ref.id + '&project=Characters&original=svg',
    { headers },
  )
  expect(result.headers()['content-disposition']).toBe('attachment')
  expect(await result.body()).toEqual(svg)
})
