import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'

const task = 'A pickup menu for Third Slice'
async function post(page: Page, body: unknown) {
  return page.request.post('/api/library', { headers: { 'X-Slopless': '1' }, data: body })
}
async function setUp(page: Page, project: string) {
  expect((await post(page, { action: 'project', name: project })).ok()).toBe(true)
  for (const [i, example] of ['forma', 'ledger'].entries()) {
    const saved = await page.request.post('/api/library', {
      headers: { 'X-Slopless': '1' },
      multipart: {
        title: 'Slice ' + (i + 1),
        project,
        image: {
          name: `slice-${i}.jpg`,
          mimeType: 'image/jpeg',
          buffer: readFileSync(`public/examples/${example}.jpg`),
        },
      },
    })
    expect(saved.ok()).toBe(true)
  }
  await page.addInitScript(() => localStorage.setItem('slopless-guide-v1-local', 'yes'))
  await page.goto('/')
  await page.getByRole('navigation').getByRole('button', { name: project }).click()
}
// The local library is shared by every test file, so leave nothing behind.
test.afterEach(async ({ page }) => {
  const headers = { 'X-Slopless': '1' }
  const { projects, references, briefs } = await (
    await page.request.get('/api/library', { headers })
  ).json()
  for (const project of ['Third Slice', 'Retry project', 'Closing project', 'Next project']) {
    if (!projects.includes(project)) continue
    const inside = (rows: { id: string; project: string }[]) =>
      rows.filter((row) => row.project === project).map((row) => row.id)
    const confirmedIds = inside(references)
    const removed = await post(page, {
      action: 'delete-project',
      project,
      mode: confirmedIds.length ? 'purge' : 'empty',
      confirmedIds,
      confirmedBriefs: inside(briefs),
    })
    expect(removed.ok()).toBe(true)
  }
})
async function generate(page: Page, text = task) {
  await page.getByRole('button', { name: 'Build brief', exact: true }).click()
  await page.getByLabel('What are you designing?').fill(text)
  await page.getByRole('button', { name: 'I’ll pick' }).click()
  await page.getByRole('button', { name: 'Select Slice 2' }).click()
  await page.getByRole('button', { name: 'Generate brief' }).click()
}

test('a generated brief is saved, stays as written and can start another', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await setUp(page, 'Third Slice')
  await generate(page)
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Saved in')).toBeVisible()
  // Changing the analysis option updates the same saved brief.
  await dialog.locator('summary', { hasText: 'References' }).click()
  await dialog.getByRole('checkbox').uncheck()
  await expect(dialog.getByText('Saved in')).toBeVisible()
  const text = await dialog.locator('#brief-text').innerText()
  await dialog.getByRole('button', { name: 'Third Slice', exact: true }).click()

  const tabs = page.getByRole('group', { name: 'Project contents' })
  await expect(tabs.getByRole('button', { name: 'Briefs1' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  const list = page.getByRole('list', { name: 'Saved briefs' })
  await expect(list.getByRole('listitem')).toHaveCount(1)

  // Delete the image it used. The brief keeps its text and the image's name.
  const library = await (
    await page.request.get('/api/library', { headers: { 'X-Slopless': '1' } })
  ).json()
  const used = library.references.find(
    (r: { title: string; project: string }) => r.title === 'Slice 2' && r.project === 'Third Slice',
  )
  expect((await post(page, { action: 'delete', id: used.id })).ok()).toBe(true)
  await page.reload()
  await page.getByRole('navigation').getByRole('button', { name: 'Third Slice' }).click()
  await page.getByRole('button', { name: 'Briefs1' }).click()
  await page.getByRole('button', { name: 'Open brief ' + task }).click()
  await expect(dialog.getByText('No longer in your library')).toBeVisible()
  expect(await dialog.locator('#brief-text').innerText()).toBe(text)
  await dialog.getByRole('button', { name: 'Copy for any AI chat' }).click()
  await expect(dialog.getByRole('button', { name: 'Copied' })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(task)

  await dialog.getByRole('button', { name: 'Rename brief' }).click()
  await dialog.getByLabel('Brief name').fill('Menu, first pass')
  await dialog.getByRole('button', { name: 'Save name' }).click()
  await expect(dialog.getByRole('heading', { name: 'Menu, first pass' })).toBeVisible()

  await dialog.getByRole('button', { name: 'Use as a starting point' }).click()
  await expect(dialog.getByLabel('What are you designing?')).toHaveValue(task)
  await expect(dialog.getByRole('button', { name: 'I’ll pick' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(dialog.getByText('Pick at least one image')).toBeVisible()
  await dialog.getByRole('button', { name: 'Slopless picks' }).click()
  await dialog.getByRole('button', { name: 'Generate brief' }).click()
  await expect(dialog.getByText('Saved in')).toBeVisible()
  await dialog.getByRole('button', { name: 'Third Slice', exact: true }).click()
  await expect(list.getByRole('listitem')).toHaveCount(2)

  await page.getByRole('button', { name: 'Open brief Menu, first pass' }).click()
  await dialog.getByRole('button', { name: 'Delete brief' }).click()
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(list.getByRole('listitem')).toHaveCount(1)
})

test('a failed save says so and can be retried', async ({ page }) => {
  await setUp(page, 'Retry project')
  let fail = true
  await page.route('**/api/library', (route) =>
    fail && route.request().postData()?.includes('save-brief')
      ? route.fulfill({ status: 502, json: { error: 'Busy' } })
      : route.fallback(),
  )
  await generate(page)
  await expect(page.getByText('Couldn’t save this brief.')).toBeVisible()
  fail = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('Saved in')).toBeVisible()
})

test('deleting a project asks about its briefs and can move them', async ({ page }) => {
  expect((await post(page, { action: 'project', name: 'Next project' })).ok()).toBe(true)
  await setUp(page, 'Closing project')
  await generate(page)
  await expect(page.getByText('Saved in')).toBeVisible()
  // A page that has not seen the brief cannot delete it.
  const blind = await post(page, {
    action: 'delete-project',
    project: 'Closing project',
    mode: 'empty',
  })
  expect(blind.status()).toBe(409)
  await page.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: 'Edit project' }).click()
  await page.getByRole('button', { name: 'Delete project' }).click()
  await expect(page.getByText('these 2 references and 1 brief?')).toBeVisible()
  await page.getByLabel('Move references and briefs').check()
  await page.getByLabel(/^Move 2 references and 1 brief to/).selectOption('Next project')
  await page.getByRole('button', { name: 'Move and delete project' }).click()
  await page.getByRole('navigation').getByRole('button', { name: 'Next project' }).click()
  await page.getByRole('button', { name: 'Briefs1' }).click()
  await expect(page.getByRole('button', { name: 'Open brief ' + task })).toBeVisible()
})

test('portable files match the copied selection and a missing original is not substituted', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await setUp(page, 'Third Slice')
  // This suite shares the database. A saved settings revision suppresses first-run
  // onboarding in later specs, so keep this editor interaction in this page only.
  await page.route('**/api/library', async (route) => {
    const req = route.request()
    if (req.method() === 'POST' && req.headers()['content-type']?.includes('application/json')) {
      const data = req.postDataJSON()
      if (data.action === 'directions')
        return route.fulfill({ json: { ...data.settings, revision: 1 } })
    }
    await route.continue()
  })
  await page.getByText('Brand guidelines', { exact: true }).click()
  await page.getByLabel('Project requirements').fill('Type on paper. #AA9988')
  await page.getByRole('button', { name: 'Save guidelines' }).click()
  await expect(page.getByText('Brand guidelines · Saved')).toBeVisible()
  await generate(page, task)
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Copy for any AI chat' }).click()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied).toContain('01-Slice-2.jpg')
  expect(copied).toContain('#AA9988')
  expect(copied).not.toContain('Slice 1')
  // Inspect the actual paste event in a clean document without Slopless.
  const target = await context.newPage()
  await target.setContent('<textarea></textarea>')
  await target.evaluate(() =>
    document.addEventListener('paste', (e) => {
      document.title = String(e.clipboardData?.files.length)
    }),
  )
  await target.locator('textarea').focus()
  await target.keyboard.press('ControlOrMeta+v')
  await expect(target.locator('textarea')).toHaveValue(copied)
  await expect(target).toHaveTitle('0')
  await target.close()
  const pdfDownloading = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Download brief (PDF)' }).click()
  const pdf = readFileSync(await (await pdfDownloading).path())
  const { PDFDocument } = await import('pdf-lib')
  expect((await PDFDocument.load(pdf)).getPage(0).getSize()).toEqual({ width: 680, height: 880 })
  await dialog.locator('.delivery').screenshot({ path: 'test-results/downloads.png' })
  const downloading = page.waitForEvent('download')
  await dialog.getByText('Brief + assets (.zip)').click()
  const { unzipSync, strFromU8 } = await import('fflate')
  const zip = unzipSync(readFileSync(await (await downloading).path()))
  expect(strFromU8(zip['Brief.txt'])).toEqual(copied)
  expect(strFromU8(zip['Brief.md'])).toContain(task)
  expect(strFromU8(zip['manifest.json'])).not.toContain('Font unavailable')
  expect(Buffer.from(zip['References/01-Slice-2.jpg'])).toEqual(
    readFileSync('public/examples/ledger.jpg'),
  )
  const { assets } = JSON.parse(strFromU8(zip['manifest.json']))
  expect(assets.length).toBe(1)
  expect(
    (
      await page.request.get('/api/library?asset=' + assets[0].id + '&project=Other&original=jpg', {
        headers: { 'X-Slopless': '1' },
      })
    ).status(),
  ).toBe(409)
  expect(
    (
      await page.request.get('/api/library?asset=' + assets[0].id + '&project=Third%20Slice')
    ).status(),
  ).toBe(403)
  await page.route('**/api/library?asset=**&original=jpg', (r) => r.fulfill({ status: 404 }))
  await dialog.getByRole('button', { name: 'Edit task' }).click()
  await dialog.getByRole('button', { name: 'Generate brief' }).click()
  await expect(dialog.locator('.delivery')).toContainText('Slice 2 is unavailable')
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
})

test('a launch brief asks for the product name before it is copied', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await setUp(page, 'Third Slice')
  const { briefs: before } = await (
    await page.request.get('/api/library', { headers: { 'X-Slopless': '1' } })
  ).json()
  await page.getByRole('button', { name: 'Build brief', exact: true }).click()
  await page
    .getByLabel('What are you designing?')
    .fill('Instagram post announcing the launch of our new ring')
  await page.getByRole('button', { name: 'Generate brief' }).click()
  const dialog = page.getByRole('dialog')
  const text = dialog.locator('#brief-text')
  await expect(dialog.getByText('Saved in')).toBeVisible()
  await expect(text).toContainText('Product name — Not given.')
  const field = dialog.getByLabel('Which product is this for?')
  const add = dialog.getByRole('button', { name: 'Add to brief' })
  await expect(add).toBeDisabled()
  await field.fill('Soma One')
  await field.press('Enter')
  await expect(field).toHaveCount(0)
  await expect(text).toContainText('Product name — "Soma One".')
  await expect(dialog.getByText('Saved in')).toBeVisible()
  await dialog.getByRole('button', { name: 'Copy for connected agent' }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    'Product name: Soma One',
  )
  // The answer updates the same saved brief and stays in the task.
  await expect
    .poll(async () => {
      const { briefs } = await (
        await page.request.get('/api/library', { headers: { 'X-Slopless': '1' } })
      ).json()
      return briefs.length - before.length
    })
    .toBe(1)
  await dialog.getByRole('button', { name: 'Edit task' }).click()
  await expect(page.getByLabel('What are you designing?')).toHaveValue(/\nProduct name: Soma One$/)
})

test('a print brief warns about a small logo and a missing paper size', async ({ page }) => {
  await setUp(page, 'Third Slice')
  const small = await sharp('public/examples/forma.jpg').resize({ width: 190 }).png().toBuffer()
  const saved = await page.request.post('/api/library', {
    headers: { 'X-Slopless': '1' },
    multipart: {
      title: 'Third Slice logo',
      project: 'Third Slice',
      logo: 'true',
      image: { name: 'logo.png', mimeType: 'image/png', buffer: small },
    },
  })
  expect(saved.ok()).toBe(true)
  await page.reload()
  await page.getByRole('navigation').getByRole('button', { name: 'Third Slice' }).click()
  await page.getByRole('button', { name: 'Build brief', exact: true }).click()
  const field = page.getByLabel('What are you designing?')
  await field.fill('A digital print poster for the summer menu')
  await page.getByRole('button', { name: 'Generate brief' }).click()
  const dialog = page.getByRole('dialog')
  const delivery = dialog.locator('.delivery')
  await expect(delivery).toContainText('Third Slice logo is only 190 ×')
  await expect(delivery).toContainText('No paper size in the task')
  await expect(dialog.locator('#brief-text')).toContainText('Final size — Not given.')
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await dialog.getByRole('button', { name: 'Edit task' }).click()
  await field.fill('A digital print poster for the summer menu, 18 x 24 in')
  await page.getByRole('button', { name: 'Generate brief' }).click()
  await expect(dialog.locator('#brief-text')).toContainText('Final size — 18 × 24 in')
  await expect(delivery).not.toContainText('No paper size')
})
