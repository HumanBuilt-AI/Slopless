import { test, expect, type Locator } from '@playwright/test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js'
import { examples } from '../src/lib/examples'
import { initialSettings } from '../src/lib/directions'

test('the wordmark stays on one line with a centered beta tag at every sidebar width', async ({
  page,
}) => {
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { ...examples(), settings: { ...initialSettings(), revision: 1 } } }),
  )
  await page.goto('/')
  for (const width of [320, 850, 851, 1016, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 850 })
    const header = page.locator(width > 850 ? '.rail-top' : '.mobile')
    const brand = header.locator('.brand')
    await expect(brand).toBeVisible()
    const { lines, off, end, icon } = await brand.evaluate((el) => {
      const count = (node: Node) => {
        const range = document.createRange()
        range.selectNodeContents(node)
        return new Set(Array.from(range.getClientRects(), (rect) => Math.round(rect.top))).size
      }
      const tag = el.querySelector('.beta-tag')!
      const center = (node: Element) => {
        const { x, y, width, height } = node.getBoundingClientRect()
        return { x: x + width / 2, y: y + height / 2 }
      }
      const text = tag.querySelector('path')!
      const pill = tag.querySelector('rect')!
      return {
        lines: count(tag.previousSibling!),
        off: {
          x: Math.abs(center(text).x - center(pill).x),
          y: Math.abs(center(text).y - center(pill).y),
        },
        end: tag.getBoundingClientRect().right,
        icon: el.parentElement!.querySelector('.icon')!.getBoundingClientRect().left,
      }
    })
    expect({ width, lines }).toEqual({ width, lines: 1 })
    expect(off.x).toBeLessThan(0.1)
    expect(off.y).toBeLessThan(0.1)
    expect(end).toBeLessThanOrEqual(icon)
  }
})

test('marking a reference as the logo puts it in every automatic brief for its project', async ({
  page,
}) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const add = async (title: string, logo: boolean) => {
    await button('Add reference').first().click()
    await page.getByLabel('Choose screenshot').setInputFiles('public/examples/wilder.jpg')
    await page.getByLabel('Title', { exact: true }).fill(title)
    if (logo) await page.getByText('This is our logo', { exact: true }).click()
    const again = button('Add anyway')
    if (await again.isVisible()) await again.click()
    await button('Save reference').click()
    await expect(button('Open ' + title)).toBeVisible()
  }
  await page.goto('/')
  await page.getByText('Skip to library').click()
  await button('New project').click()
  await page.getByLabel('Project name').fill('Bakery')
  await button('Create project').click()
  await add('Window sign', true)
  await add('Bread photo', false)
  await expect(page.locator('.logo-tag')).toHaveCount(1)

  await button('Open Window sign').click()
  const mark = page.getByRole('switch', { name: 'This is our logo' })
  await expect(mark).toBeChecked()
  await page.getByText('Reference purpose', { exact: true }).click()
  await expect(page.getByLabel('Inspiration only')).toBeDisabled()
  await page.getByRole('dialog').screenshot({ path: 'test-results/logo-switch.png' })
  await button('Cancel').click()

  await button('Build brief').first().click()
  await page.getByLabel('What are you designing?').fill('Poster for sourdough')
  await button('Generate brief').click()
  await expect(page.locator('#brief-text')).toContainText('Brand logo — The designer marked this')
  await page.keyboard.press('Escape')

  await button('Open Window sign').click()
  await mark.focus()
  await page.keyboard.press('Space')
  await expect(mark).not.toBeChecked()
  await button('Save changes').click()
  await expect(page.locator('.logo-tag')).toHaveCount(0)
  // Later tests share this library, so leave it as it was.
  const headers = { 'X-Slopless': '1' }
  const send = (data: object) => page.request.post('/api/library', { headers, data })
  const library = await (await page.request.get('/api/library', { headers })).json()
  const own = <T extends { project: string }>(rows: T[]) =>
    rows.filter((r) => r.project === 'Bakery')
  const saved: { id: string; project: string; logo?: boolean }[] = own(library.references)
  expect(saved.map((r) => !!r.logo)).toEqual([false, false])
  for (const { id } of own<{ id: string; project: string }>(library.briefs))
    await send({ action: 'delete-brief', id })
  for (const { id } of saved) await send({ action: 'delete', id })
  expect((await send({ action: 'delete-project', project: 'Bakery', mode: 'empty' })).ok()).toBe(
    true,
  )
})

test('glass actions and layout controls respect accessibility settings', async ({ page }) => {
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { ...examples(), settings: { ...initialSettings(), revision: 1 } } }),
  )
  await page.goto('/')
  const add = page.getByRole('button', { name: 'Add reference', exact: true })
  const edge = () => add.evaluate((el) => getComputedStyle(el, '::before').content)
  await add.hover({ position: { x: 10, y: 12 } })
  await expect(add).toHaveCSS('background-color', 'rgb(255, 122, 43)')
  await expect(add).toHaveCSS('border-radius', '12px')
  const first = await add.evaluate((el) => el.style.getPropertyValue('--light-at'))
  expect(first).toContain('px')
  await add.hover({ position: { x: 80, y: 12 } })
  expect(await add.evaluate((el) => el.style.getPropertyValue('--light-at'))).not.toBe(first)
  await page.mouse.move(0, 0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await edge()).toBe('none')
  const list = page.getByRole('button', { name: 'List view' })
  await list.focus()
  await page.keyboard.press('Enter')
  await expect(list).toHaveAttribute('aria-pressed', 'true')
  await expect(list).toBeFocused()
  const moving = () =>
    page
      .locator('.collection .folder-stack')
      .first()
      .evaluate((el) => el.getAnimations().some((animation) => animation.id === 'reference-layout'))
  expect(await moving()).toBe(false)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  // The move lasts 310ms, so look in the same step as the click. A busy machine can take longer
  // than that to answer a second question.
  const clickMoves = (button: Locator) =>
    button.evaluate((el: HTMLElement) => {
      el.click()
      return document
        .querySelector('.collection .folder-stack')!
        .getAnimations()
        .some((animation) => animation.id === 'reference-layout')
    })
  expect(await clickMoves(page.getByRole('button', { name: 'Grid view' }))).toBe(true)
  expect(await clickMoves(list)).toBe(true)
  await expect.poll(moving).toBe(false)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const segment = page.getByRole('group', { name: 'Reference layout' })
  const pill = () =>
    segment.evaluate((el) => {
      const style = getComputedStyle(el, '::before')
      return [style.left, style.width, style.backgroundColor, style.transitionDuration]
    })
  const listLeft = await list.evaluate((el) => (el as HTMLElement).offsetLeft + 'px')
  expect(await pill()).toEqual([listLeft, '43px', 'rgb(242, 237, 228)', '0s'])
  await expect(segment).not.toHaveAttribute('data-gooey')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }],
  })
  await expect(segment).toHaveCSS('background-color', 'rgb(27, 24, 21)')
  expect(
    await add.evaluate((el) => {
      const style = getComputedStyle(el)
      return [style.backdropFilter, style.backgroundColor, style.transitionDuration]
    }),
  ).toEqual(['none', 'rgb(242, 237, 228)', '0s'])
  await add.hover()
  await expect(add).toHaveCSS('background-color', 'rgb(255, 122, 43)')
  expect(await edge()).toBe('none')

  await page.getByRole('navigation').getByText('Directions').click()
  await page.getByRole('button', { name: 'New direction' }).click()
  const bar = page.locator('.pick-bar')
  await expect(bar).toHaveCSS('backdrop-filter', 'none')
  await session.send('Emulation.setEmulatedMedia', { features: [] })
  await expect(bar).toHaveCSS('backdrop-filter', /url\(/)
  await page.getByRole('button', { name: 'Select Forma Studio' }).click()
  await expect(bar).toContainText('1 selected')
  await page.setViewportSize({ width: 320, height: 640 })
  await expect(bar).toBeInViewport({ ratio: 1 })
  await bar.getByRole('button', { name: 'Deselect Forma Studio' }).click()
  await expect(bar).toContainText('0 selected')
})

test('Library groups artwork by project and keeps search and stars at image level', async ({
  page,
}) => {
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { ...examples(), settings: { ...initialSettings(), revision: 1 } } }),
  )
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const studio = button('Open Studio site folder')
  const folders = page.locator('.folder')
  await expect(folders).toHaveCount(3)
  await expect(studio).toHaveAccessibleDescription('5 references')
  await expect(folders.locator('img')).toHaveCount(3)
  await expect(studio.locator('img')).toHaveAttribute('alt', 'Forma Studio')
  await expect(button('Open Product UI folder')).toHaveAccessibleDescription('1 reference')
  await page.getByLabel('Sort references').selectOption('Oldest first')
  await expect(studio.locator('img')).toHaveAttribute('alt', 'North Office')
  await page.getByLabel('Sort references').selectOption('Name A–Z')
  await expect(folders.locator('h3')).toHaveText(['Field journal', 'Product UI', 'Studio site'])
  await button('List view').click()
  await expect(page.locator('.list .folder')).toHaveCount(3)
  await studio.click()
  await expect(page.getByRole('heading', { name: 'Studio site', exact: true })).toBeVisible()
  await expect(page.locator('.list .ref')).toHaveCount(5)
  await expect(button('Open Forma Studio')).toBeVisible()
  const back = button('Back to Library')
  await expect(back).toBeFocused()
  await back.press('Enter')
  await expect(studio).toBeFocused()
  await page.getByLabel('Search references').fill('architecture')
  await expect(folders).toHaveCount(0)
  await expect(page.locator('.list .ref')).toHaveCount(2)
  await button('Clear search').click()
  await expect(folders).toHaveCount(3)
  await page.getByRole('button', { name: /^Starred/ }).click()
  await expect(page.locator('.list .ref')).toHaveCount(3)
  await expect(button('Open Wildland Journal')).toBeVisible()
})

test('folder flip previews reset on exit, respect reduced motion and work by keyboard', async ({
  page,
}) => {
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { ...examples(), settings: { ...initialSettings(), revision: 1 } } }),
  )
  await page.goto('/')
  const journal = page.getByRole('button', { name: 'Open Field journal folder' })
  const front = journal.locator('.front img')
  await journal.hover()
  await expect(front).toHaveAttribute('alt', 'Tidal Research')
  await page.mouse.move(0, 0)
  await expect(front).toHaveAttribute('alt', 'Wildland Journal')
  await expect(journal.locator('img')).toHaveCount(1)
  await journal.hover()
  await expect(front).toHaveAttribute('alt', 'Tidal Research')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(front).toHaveAttribute('alt', 'Wildland Journal')
  await page.mouse.move(0, 0)
  await journal.hover()
  await expect(journal.locator('img')).toHaveCount(1)
  await expect(journal.locator('[data-turn]')).toHaveCount(0)
  await page.mouse.move(0, 0)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.getByRole('button', { name: 'Open Studio site folder' }).focus()
  await page.keyboard.press('Tab')
  await expect(journal).toBeFocused()
  await expect(front).toHaveAttribute('alt', 'Tidal Research')
  await expect(front).toHaveAttribute('alt', 'Terrain Magazine')
  await expect(front).toHaveAttribute('alt', 'Wildland Journal')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Open Wildland Journal' })).toBeVisible()
})

test('portrait references keep their framing and align with adjacent previews', async ({
  page,
}) => {
  const library = examples()
  const sizes = [
    [700, 800],
    [600, 800],
    [1200, 900],
  ]
  const references = sizes.map(([width, height], index) => ({
    ...library.references[index],
    project: 'Studio site',
    width,
    height,
  }))
  await page.route('**/api/library', (route) =>
    route.fulfill({
      json: { ...library, references, settings: { ...initialSettings(), revision: 1 } },
    }),
  )
  // The click leaves the pointer over a card, which lifts on hover. Measure the cards at rest.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Open Studio site folder' }).click()
  await page.mouse.move(0, 0)
  const thumbs = page.locator('.library-grid .thumb')
  await expect(thumbs).toHaveCount(3)
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    const boxes = await thumbs.evaluateAll((nodes) =>
      nodes.map((node) => {
        const { width, height, bottom } = node.getBoundingClientRect()
        return {
          ratio: width / height,
          bottom,
          fit: getComputedStyle(node.querySelector('img')!).objectFit,
        }
      }),
    )
    for (const [index, box] of boxes.entries()) {
      expect(box.ratio).toBeCloseTo(sizes[index][0] / sizes[index][1], 2)
      expect(box.fit).toBe('contain')
      if (index < 2 || width === 1440)
        expect(Math.abs(box.bottom - boxes[0].bottom)).toBeLessThan(1)
    }
  }
})

test('Save, reload, search, star, edit, preview brief, delete', async ({ page }) => {
  await page.goto('/')
  await page.getByText('Skip to library').click()
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(button('Open Studio site folder')).toBeVisible()
  await page.screenshot({ path: 'test-results/library.jpg', quality: 90 })
  await button('Hide sidebar').click()
  await expect(page.getByRole('navigation')).toBeHidden()
  await expect(button('Show sidebar')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(button('Hide sidebar')).toBeFocused()
  await button('New project').click()
  await page.getByLabel('Project name').fill('Garden')
  await button('Create project').click()
  await expect(page.getByRole('heading', { name: 'Garden' })).toBeVisible()
  await button('Add reference').first().click()
  await page.getByLabel('Choose screenshot').setInputFiles('public/examples/wilder.jpg')
  await page.getByLabel('Title', { exact: true }).fill('Wildflowers')
  await page.screenshot({ path: 'test-results/add.jpg', quality: 90 })
  await page.getByLabel('Designer note').fill('Botanical illustrations')
  await page.getByText('Reference purpose', { exact: true }).click()
  await button('Illustration').click()
  await page
    .getByRole('textbox', { name: 'Borrow', exact: true, includeHidden: true })
    .fill('Fine linework')
  await page
    .getByRole('textbox', { name: 'Avoid', exact: true, includeHidden: true })
    .fill('Heavy outlines')
  await page.getByLabel('Inspiration only').check()
  await page
    .getByRole('textbox', { name: 'Borrow', exact: true, includeHidden: true })
    .scrollIntoViewIfNeeded()
  await page.getByRole('dialog').screenshot({ path: 'test-results/purpose.png' })
  await expect(page.getByLabel('Tags', { exact: true })).toBeHidden()
  await page.getByText('Tags and source link').click()
  await page.getByLabel('Tags', { exact: true }).fill('flora, flowers')
  await page.getByLabel('Source URL').fill('https://example.com/garden')
  await page.getByText('Tags and source link').click()
  await button('Save reference').click()
  await expect(page.locator('.metadata')).toContainText('Botanical illustrations')
  await expect(button('Open Wildflowers')).toBeVisible()
  await button('Star Wildflowers').click()
  await expect(button('Unstar Wildflowers')).toBeVisible()
  await page.reload()
  await expect(button('Open Garden folder')).toHaveAccessibleDescription('1 reference')
  await page.getByLabel('Search references').fill('botanical')
  await expect(page.locator('.ref')).toHaveCount(1)
  await button('List view').click()
  await button('Open Wildflowers').click()
  await expect(page.getByLabel('Tags', { exact: true })).toHaveValue(/^flora, flowers(,|$)/)
  await expect(page.getByLabel('Source URL')).toHaveValue('https://example.com/garden')
  await expect(page.getByLabel('Design observations')).toHaveValue(/light areas/)
  await expect(button('Illustration')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('Inspiration only')).toBeChecked()
  await expect(
    page.getByRole('textbox', { name: 'Borrow', exact: true, includeHidden: true }),
  ).toHaveValue('Fine linework')
  await page
    .getByRole('textbox', { name: 'Borrow', exact: true, includeHidden: true })
    .fill('Fine etched linework')
  await page.getByLabel('Designer note').fill('Layered botanical photography')
  await button('Save changes').click()
  await page
    .getByRole('navigation')
    .getByRole('button', { name: /Garden/ })
    .click()
  await button('Build brief').click()
  await page.getByLabel('What are you designing?').fill('Botanical photography portfolio')
  await button('Generate brief').click()
  await expect(page.locator('.brief')).toContainText('Borrow — Fine etched linework')
  await expect(page.locator('.brief')).toContainText('Avoid — Heavy outlines')
  await expect(page.locator('.brief')).toContainText('Layered botanical photography')
  await expect(page.locator('.brief')).not.toContainText('Wildland Journal')
  const result = page.locator('.brief')
  const brief = result.locator('.brief-text pre')
  await expect(button('Copy for any AI chat')).toBeInViewport()
  const tooltip = result.getByRole('tooltip')
  await expect(tooltip).toHaveCount(0)
  await button('Copy for connected agent').hover()
  await expect(tooltip).toHaveText(/connected to Slopless/)
  await button('Copy for any AI chat').hover()
  await expect(tooltip).toHaveText(/aren’t included/)
  await page.keyboard.press('Tab')
  await button('Copy for connected agent').focus()
  await page.keyboard.press('Escape')
  await expect(button('Copy for any AI chat')).toBeVisible()
  await page.mouse.move(0, 0)
  await expect(tooltip).toHaveCount(0)
  const size = page.viewportSize()!
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(tooltip).toHaveCount(2)
  await page.setViewportSize(size)
  await expect(result.locator('.recommendation')).toBeHidden()
  await button('Read full brief').click()
  await expect(brief).toContainText('Design checks')
  await expect(brief).toHaveCSS('max-height', 'none')
  expect(await brief.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await result.locator('summary').filter({ hasText: 'References' }).click()
  await expect(result.locator('.recommendation img')).toBeVisible()
  await page.screenshot({ path: 'test-results/brief.jpg', quality: 90 })
  await button('Close').click()
  await button('Open Wildflowers').click()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect
    .poll(() => page.getByRole('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth))
    .toBe(true)
  await button('Illustration').click()
  await page.getByRole('textbox', { name: 'Borrow', exact: true, includeHidden: true }).clear()
  await page.getByRole('textbox', { name: 'Avoid', exact: true, includeHidden: true }).clear()
  await page.getByLabel('Inspiration only').uncheck()
  await button('Save changes').click()
  await button('Open Wildflowers').click()
  await expect(page.locator('textarea[name=borrow]')).toHaveValue('')
  await button('Delete reference').click()
  await button('Delete').click()
  await expect(button('Open Wildflowers')).toHaveCount(0)

  // The local library is shared across tests. Remove only this project, which now
  // holds nothing but the brief made above.
  const headers = { 'X-Slopless': '1' }
  const { briefs } = await (await page.request.get('/api/library', { headers })).json()
  const confirmedBriefs = briefs
    .filter((b: { project: string }) => b.project === 'Garden')
    .map((b: { id: string }) => b.id)
  const cleanup = await page.request.post('/api/library', {
    headers,
    data: { action: 'delete-project', project: 'Garden', mode: 'empty', confirmedBriefs },
  })
  await expect(cleanup).toBeOK()
})
test('MCP SDK client completes a real tool and upload round trip', async ({
  page,
  request,
  baseURL,
}) => {
  const headers = { 'X-Slopless': '1' }
  expect((await request.post('/mcp')).status()).toBe(401)
  expect((await request.get('/api/library')).status()).toBe(403)
  expect(
    (
      await request.get('/api/library', {
        headers: { ...headers, Origin: 'https://other.invalid' },
      })
    ).status(),
  ).toBe(403)
  const resp = await request.post('/api/library', {
    headers,
    data: { action: 'key', mode: 'create' },
  })
  expect(resp.ok()).toBeTruthy()
  const { key } = await resp.json()
  const client = new Client({ name: 'slopless-test', version: '1.0' })
  await client.connect(
    new StreamableHTTPClientTransport(new URL('/mcp', baseURL), {
      requestInit: { headers: { authorization: 'Bearer ' + key } },
    }),
  )
  try {
    expect((await client.listTools()).tools.map((t) => t.name).sort()).toEqual([
      'add_finished_piece',
      'add_reference',
      'check_finished_file',
      'get_critique_brief',
      'get_design_brief',
      'list_library',
      'report_reference_usage',
      'review_design',
    ])
    const prompts = await client.listPrompts()
    expect(prompts.prompts.map((p) => p.name)).toContain('slopless')
    const prompt = await client.getPrompt({
      name: 'slopless',
      arguments: { task: 'Design a portfolio', direction: 'House style' },
    })
    expect(prompt.messages[0].content).toMatchObject({
      type: 'text',
      text: expect.stringContaining('"direction":"House style"'),
    })
    const get = async (project: string, task: string) =>
      CallToolResultSchema.parse(
        await client.callTool({ name: 'get_design_brief', arguments: { project, task } }),
      )
    const data = await get('Studio site', 'Architecture studio portfolio')
    expect(data.structuredContent?.review_plan).toContainEqual(
      expect.objectContaining({ id: 'portfolio' }),
    )
    const review = await client.callTool({
      name: 'review_design',
      arguments: { task: 'Architecture studio portfolio', revision: 'preview', evidence: [] },
    })
    expect(review.structuredContent).toMatchObject({ status: 'incomplete' })
    const receipt = await client.callTool({
      name: 'report_reference_usage',
      arguments: {
        project: 'Studio site',
        task: 'Architecture studio portfolio',
        brief_id: data.structuredContent?.brief_id,
        used: [],
      },
    })
    expect(receipt.structuredContent).toMatchObject({
      used: [],
      unused: expect.arrayContaining([expect.objectContaining({ title: 'Forma Studio' })]),
    })
    expect(data.content[0]).toMatchObject({
      type: 'text',
      text: expect.stringContaining('Forma Studio'),
    })
    expect(data.content[1]).toMatchObject({ type: 'image', mimeType: 'image/jpeg' })
    expect((await get('Invalid', 'New website')).isError).toBeTruthy()
    const add = CallToolResultSchema.parse(
      await client.callTool({
        name: 'add_reference',
        arguments: {
          project: 'Product UI',
          note: 'An unusual terracotta detail',
          source_url: 'https://example.com/details',
        },
      }),
    )
    if (add.content[0].type !== 'text') throw Error('Expected an upload link')
    const link = String(add.content[0].text).split('\n').at(-1)!
    await page.goto(link)
    await expect(page.getByLabel('Designer note')).toHaveValue('An unusual terracotta detail')
    await expect(page.locator('dialog select')).toBeDisabled()
    await expect(page.getByLabel('Choose screenshot')).toHaveJSProperty('multiple', false)
    await page.getByLabel('Choose screenshot').setInputFiles('public/examples/offset.jpg')
    await page.getByRole('button', { name: 'Save reference' }).click()
    await expect(page.getByRole('button', { name: 'Open offset', exact: true })).toBeVisible()
    const result = await get('Product UI', 'terracotta')
    expect(result.content[0]).toMatchObject({
      type: 'text',
      text: expect.stringContaining('An unusual terracotta detail'),
    })
    expect(result.content[1]).toMatchObject({ type: 'image' })
    const unrelated = await get('Studio site', 'terracotta')
    expect(unrelated.structuredContent?.matches).toEqual([])
    expect(unrelated.structuredContent?.project_candidates).toHaveLength(5)
    expect(JSON.stringify(unrelated.structuredContent?.project_candidates)).not.toContain(
      'An unusual terracotta detail',
    )
    expect(
      (
        await request.post('/api/library', {
          headers,
          data: { action: 'upload-info', token: link.split('=')[1] },
        })
      ).status(),
    ).toBe(410)
    await request.post('/api/library', { headers, data: { action: 'key', mode: 'revoke' } })
    await expect(client.listTools()).rejects.toThrow()

    // The next workspace test clears only starter content. Remove this test's upload.
    await page.getByRole('button', { name: 'Open offset', exact: true }).click()
    await page.getByRole('button', { name: 'Delete reference', exact: true }).click()
    await page.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Open offset', exact: true })).toHaveCount(0)
  } finally {
    await client.close()
  }
})
test('phone navigation, layout and sample details', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByText('Skip to library').click()
  await expect(page.getByRole('button', { name: 'Open Studio site folder' })).toBeVisible()
  await expect(
    page.evaluate(() => document.documentElement.scrollWidth),
  ).resolves.toBeLessThanOrEqual(390)
  await page.getByLabel('Open navigation').click()
  await page.getByRole('dialog').getByText('Field journal').click()
  await page.waitForFunction(() => Array.from(document.images).every((i) => i.complete))
  await page.screenshot({ path: 'test-results/mobile.jpg', quality: 90 })
  await page.getByRole('button', { name: 'Open Wildland Journal' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(
    page.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).resolves.toBe(true)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
test('workspace removes only starter content and works with an empty library', async ({ page }) => {
  // Starter projects that hold a saved brief stay, so remove the briefs earlier tests made.
  const headers = { 'X-Slopless': '1' }
  const { briefs } = await (await page.request.get('/api/library', { headers })).json()
  for (const { id } of briefs)
    await page.request.post('/api/library', { headers, data: { action: 'delete-brief', id } })
  await page.goto('/')
  await page.getByText('Skip to library').click()
  await page.getByRole('button', { name: 'New project' }).click()
  await page.getByLabel('Project name').fill('Blank project')
  await page.getByRole('button', { name: 'Create project', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Blank project' })).toBeVisible()
  await page.getByRole('button', { name: 'Workspace', exact: true }).click()
  await page.getByRole('button', { name: 'Workspace settings' }).click()
  await page.getByText('Clear starter examples').click()
  await page.getByRole('button', { name: 'Remove examples' }).click()
  await expect(page.getByRole('button', { name: 'Library 0', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(page.locator('.folder')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Add your first reference' })).toBeVisible()
  await page
    .getByRole('navigation')
    .getByRole('button', { name: /Blank project/ })
    .click()
  await page.getByRole('button', { name: 'Build brief' }).click()
  await page.getByLabel('What are you designing?').fill('Mobile navigation')
  await page.getByText('Generate brief').click()
  await expect(page.locator('.brief')).toContainText('No matching references')
  await expect(page.locator('.brief')).toContainText('touch targets')
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: /Directions/ }).click()
  await page.getByRole('button', { name: 'New direction' }).click()
  const offset = page.getByRole('button', { name: 'Select Offset Festival', exact: true })
  await expect(offset).toHaveCount(0)
  await page.getByRole('button', { name: 'Show starter designs' }).click()
  await offset.click()
  await page.getByRole('button', { name: 'Hide starter designs' }).click()
  await expect(offset).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Select Forma Studio' })).toHaveCount(0)
  await offset.click()
  await expect(offset).toHaveCount(0)
})

test('Discover previews designs and saves a copy only after confirmation', async ({ page }) => {
  await page.goto('/')
  await page.getByText('Skip to library').click()
  await page.getByRole('button', { name: 'Discover' }).click()
  await page.getByRole('button', { name: 'For You' }).click()
  await page.getByLabel('Search inspiration').fill('branding')
  await page.getByRole('button', { name: 'Add Offset Festival' }).click()
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Offset Festival')
  await page.getByLabel('Title', { exact: true }).fill('Poster notes')
  await page.getByLabel('Designer note').fill('Limit the palette.')
  await page.getByRole('button', { name: 'Save reference' }).click()
  await expect(page.getByRole('button', { name: 'Open Poster notes' })).toBeVisible()
})
test('first brief, new direction, project assignment, MCP override and replay', async ({
  page,
  request,
  baseURL,
}) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.goto('/')
  await expect(button('How it works')).toBeVisible()
  await page.screenshot({ path: 'test-results/welcome.jpg', animations: 'disabled', quality: 95 })
  await button('How it works').click()
  await button('Next').click()
  await button('Next').click()
  await button('Get started').click()
  if (await button('Show starter designs').isVisible()) await button('Show starter designs').click()
  await button('Select Forma Studio').click()
  await page.getByLabel('Find designs').fill('Wildland')
  await expect(button('Select Forma Studio')).toBeHidden()
  await button('Deselect Forma Studio').click()
  await expect(button('Start with words')).toBeVisible()
  await page.getByLabel('Find designs').clear()
  await expect(button('Select Forma Studio')).toHaveAttribute('aria-pressed', 'false')
  await button('Select Forma Studio').click()
  await button('Continue').click()
  await button('Typography').click()
  await page.getByLabel('What do you like?').fill('Strong wordmarks')
  await button('Save and preview brief').click()
  await expect(page.locator('.live-brief')).toContainText('Borrow Typography')
  await page.getByLabel('Try a design task').fill('Compare dashboard data')
  await expect(page.locator('.live-brief')).toContainText('align units')
  await page.screenshot({ path: 'test-results/preview.jpg', quality: 90 })
  await button('Go to library').click()
  await page.reload()
  await page.getByRole('button', { name: /Directions/ }).click()
  await button('New direction').click()
  if (await button('Show starter designs').isVisible()) await button('Show starter designs').click()
  await button('Select Wildland Journal').click()
  await button('Continue').click()
  await button('Imagery').click()
  await page.getByLabel('Direction name').fill('Travel')
  await page.getByLabel('What should your agent avoid?').fill('Busy horizons')
  await page.getByText('Design memory', { exact: true }).click()
  const decision = 'Keep portrait photos uncropped.'
  await page.getByLabel('Approved decisions').fill(decision)
  await button('Save direction').click()
  await expect(page.locator('.direction-list')).toContainText('Travel')
  await page.screenshot({ path: 'test-results/directions.jpg', quality: 90 })
  await button('Create project from sidebar').click()
  await page.getByLabel('Project name').fill('Project overrides')
  await button('Create project').click()
  await page.getByLabel('Design direction').selectOption({ label: 'Travel' })
  await expect(page.getByText('Briefs for this project use this direction.')).toBeVisible()
  await page.reload()
  await page
    .getByRole('navigation')
    .getByRole('button', { name: /Project overrides/ })
    .click()
  await button('Build brief').click()
  await page.getByLabel('What are you designing?').fill('A new homepage')
  await button('Generate brief').click()
  await expect(page.locator('.brief')).toContainText('Travel · Project setting')
  await expect(page.locator('.brief')).toContainText('Busy horizons')
  await expect(page.locator('.brief')).toContainText('Approved — ' + decision)
  await page.locator('.brief summary').filter({ hasText: 'References' }).click()
  await page.getByLabel('Include image observations').uncheck()
  await expect(page.locator('.brief pre')).not.toContainText('Observation —')
  await button('Close').click()
  const headers = { 'X-Slopless': '1' }
  const { key } = await (
    await request.post('/api/library', { headers, data: { action: 'key', mode: 'create' } })
  ).json()
  const client = new Client({ name: 'direction-test', version: '1' })
  await client.connect(
    new StreamableHTTPClientTransport(new URL('/mcp', baseURL), {
      requestInit: { headers: { authorization: 'Bearer ' + key } },
    }),
  )
  try {
    const get = async (args: Record<string, string | boolean>) =>
      CallToolResultSchema.parse(
        await client.callTool({
          name: 'get_design_brief',
          arguments: { task: 'Homepage', ...args },
        }),
      )
    const read = (args: Record<string, string | boolean>) =>
      get(args).then((r) => (r.content[0].type === 'text' ? r.content[0].text : ''))
    expect(await read({})).toContain('Strong wordmarks')
    const project = 'Project overrides'
    expect(await read({ project })).toContain('Busy horizons')
    expect((await get({ project })).structuredContent?.approved_decisions).toEqual([decision])
    const r = await get({ project, direction: 'master', include_analysis: false })
    if (r.content[0].type !== 'text') throw Error('Missing brief')
    expect(r.content[0].text).toContain('Borrow Typography')
    expect(r.content[0].text).not.toContain(decision)
    expect(r.structuredContent?.approved_decisions).toEqual([])
    expect(r.content[0].text).not.toContain('Observation —')
    expect(r.content[1].type).toBe('image')
    expect((await get({ direction: 'Imaginary' })).isError).toBeTruthy()
    expect(await read({ project })).toContain('Travel (Project setting)')
  } finally {
    await client.close()
    await request.post('/api/library', { headers, data: { action: 'key', mode: 'revoke' } })
  }
  await button('Workspace').click()
  await button('Replay the tour').click()
  await button('Skip to library').click()
  await page.getByRole('button', { name: /Directions/ }).click()
  await expect(page.locator('.direction-list article')).toHaveCount(2)
  await page
    .locator('.direction-list article')
    .filter({ hasText: 'Travel' })
    .getByRole('button', { name: 'Edit', exact: true })
    .click()
  await page.getByLabel('Make this my default direction').check()
  await page.getByText('Design memory · 1').click()
  await expect(page.getByLabel('Approved decisions')).toHaveValue(decision)
  await page.getByLabel('Approved decisions').clear()
  await button('Save direction').click()
  await expect(page.locator('.direction-list article').filter({ hasText: 'Travel' })).toContainText(
    'Default',
  )
  await page.reload()
  await button('Build brief').click()
  await expect(
    page.getByRole('combobox', { name: 'Direction', exact: true }).locator('option:checked'),
  ).toHaveText('Travel · Workspace default')
  await page.getByLabel('What are you designing?').fill('A new homepage')
  await button('Generate brief').click()
  await expect(page.locator('.brief pre')).not.toContainText(decision)
})

test('phone quick start accepts an upload and keeps it selected with an individual note', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  // This case can also run alone, before any directions have been saved.
  await page.locator('.intro,.mobile').first().waitFor()
  if (!(await button('Get started').count())) {
    await button('Open navigation').click()
    await button('Workspace').click()
    await button('Replay the tour').click()
  }
  await button('Get started').click()
  await button('Add your own').click()
  await page.getByLabel('Choose screenshot').setInputFiles('public/examples/ledger.jpg')
  await page.getByLabel('Designer note').fill('Align chart labels with values.')
  await button('Save reference').click()
  await expect(button('Select ledger')).toHaveAttribute('aria-pressed', 'true')
  await expect(
    page.evaluate(() => document.documentElement.scrollWidth),
  ).resolves.toBeLessThanOrEqual(375)
  await button('Continue').click()
  await button('Layout').click()
  await page.getByLabel('Direction name').fill('Mobile project')
  await page.screenshot({ path: 'test-results/mobile-direction.jpg', quality: 90, fullPage: true })
  await button('Save and preview brief').click()
  await expect(page.locator('.live-brief')).toContainText('Borrow Layout')
  await expect(page.locator('.live-brief pre')).toContainText('Align chart labels with values.')
  await expect(
    page.evaluate(() => document.documentElement.scrollWidth),
  ).resolves.toBeLessThanOrEqual(375)
  await page.screenshot({ path: 'test-results/mobile-preview.jpg', quality: 90, fullPage: true })
  await button('Open library').click()
  await button('Open navigation').click()
  await button('Workspace').click()
  await button('Get started').click()
  await expect(page.locator('.setup li').last()).toContainText('Completed')
})

test('Codex setup separates the project server from token-based HTTP', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.locator('.intro,.mobile').first().waitFor()
  if (await page.getByText('Skip to library').count())
    await page.getByText('Skip to library').click()
  await page.getByLabel('Open navigation').click()
  await page.getByRole('button', { name: 'Connect AI tools' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('npm run mcp:connect')
  await expect(dialog.getByRole('button', { name: 'Copy test prompt' })).toBeVisible()
  await expect(dialog.getByText('Create local token')).toBeHidden()
  await expect(
    dialog.evaluate((node) => node.scrollWidth <= node.clientWidth),
  ).resolves.toBeTruthy()
  await page.screenshot({ path: 'test-results/connect-phone.jpg', quality: 90 })
  await page.setViewportSize({ width: 1280, height: 850 })
  await page.screenshot({ path: 'test-results/connect.jpg', quality: 90 })
  await dialog.getByText('Connect another client over HTTP', { exact: false }).click()
  await expect(dialog.getByText('Create local token')).toBeVisible()
  await expect(dialog).toContainText('codex mcp add slopless_http --url')
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { key: 'local-example-for-reveal-only' } }),
  )
  await dialog.getByText('Create local token').click()
  const token = dialog.locator('.key-chars')
  await expect(token).toContainText('•')
  await dialog.getByRole('button', { name: 'Reveal token' }).click()
  await expect(token).toHaveText('local-example-for-reveal-only')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeVisible()
  await expect(token).not.toContainText('local-example-for-reveal-only')
})

test('project previews, deliberate selections and the MCP handoff agree', async ({
  page,
  context,
}) => {
  const library = examples()
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { ...library, settings: { ...initialSettings(), revision: 1 } } }),
  )
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Build brief').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('combobox', { name: 'Project', exact: true }).selectOption('Studio site')
  const gallery = dialog.locator('.infinite-menu')
  const info = gallery.locator('.infinite-menu-info')
  const title = info.locator('h3')
  const include = info.getByRole('button')
  // Software rendering on CI takes a few seconds to come to rest.
  const settled = () => expect(info).toHaveAttribute('data-moving', 'false', { timeout: 15000 })
  await settled()
  const initial = (await title.textContent())!
  await expect(title).not.toHaveText(initial, { timeout: 20000 })
  const box = (await gallery.boundingBox())!
  const x = box.x + box.width / 2
  const y = box.y + box.height * 0.4
  await page.mouse.move(x, y)
  await page.mouse.down()
  await expect(button('Play rotation')).toBeVisible()
  await page.mouse.move(x - 150, y - 40, { steps: 6 })
  await expect(info).toHaveAttribute('data-moving', 'true')
  await page.mouse.up()
  await settled()
  await expect(include).toHaveAttribute('aria-pressed', 'false')
  await page.mouse.click(x, y)
  await expect(include).toHaveAttribute('aria-pressed', 'true')
  await expect(include).toHaveText('1')
  // Picking in the gallery hands the choice to the designer.
  await expect(button('I’ll pick')).toHaveAttribute('aria-pressed', 'true')
  await dialog.screenshot({ path: 'test-results/brief-gallery.png' })
  await gallery.focus()
  await page.keyboard.press('Enter')
  await expect(include).toHaveAttribute('aria-pressed', 'false')
  const missing = dialog.locator('#brief-missing')
  await expect(missing).toHaveText('Say what you’re designing first.')
  const task = 'An Instagram ad for an AI voice recorder. $420 in January 2027.'
  await dialog.getByLabel('What are you designing?').fill(task)
  await expect(missing).toContainText('Pick at least one image')
  await expect(button('Generate brief')).toBeDisabled()
  await button('Slopless picks').click()
  await expect(missing).toHaveCount(0)
  await button('Generate brief').click()
  await expect(dialog.locator('.project-previews img')).toHaveCount(5)
  await expect(dialog.locator('.recommendation')).toHaveCount(0)
  await expect(dialog).not.toContainText('Wildland Journal')
  await dialog.screenshot({ path: 'test-results/project-previews.png' })
  await button('Edit task').click()
  const summary = dialog.locator('.reference-picker summary')
  await summary.click()
  await expect(summary).toHaveText('5 to choose from')
  await button('Use North Office').click()
  await expect(button('Use North Office')).toHaveAttribute('aria-pressed', 'false')
  await expect(summary).toHaveText('4 to choose from · 1 left out')
  await dialog.screenshot({ path: 'test-results/reference-picker-auto.png' })
  await button('I’ll pick').click()
  await expect(summary).toHaveText('None picked yet')
  await button('Select Offset Festival').click()
  await button('Select Forma Studio').focus()
  await page.keyboard.press('Enter')
  await expect(summary).toHaveText('2 picked')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(() => dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await button('Select Forma Studio').scrollIntoViewIfNeeded()
  await dialog.screenshot({ path: 'test-results/reference-picker-phone.png' })
  await button('Generate brief').click()
  await expect(dialog.locator('.recommendation h4')).toHaveText(['Offset Festival', 'Forma Studio'])
  await expect(dialog.locator('.project-previews')).toHaveCount(0)
  await dialog.locator('summary').filter({ hasText: 'References' }).click()
  await dialog.getByLabel('Include image observations').uncheck()
  await button('Copy for connected agent').click()
  await expect(button('Copied')).toBeVisible()
  const prompt = await page.evaluate(() => navigator.clipboard.readText())
  expect(prompt).toContain('local Slopless')
  const args = JSON.parse(prompt.slice(prompt.indexOf('{'), prompt.lastIndexOf('}') + 1))
  expect(args).toMatchObject({
    expected_library: 'local',
    task,
    project: 'Studio site',
    reference_ids: ['example-offset', 'example-forma'],
    reference_mode: 'only',
    include_analysis: false,
    expected_selection: { origin: 'Workspace default', candidate_ids: [] },
  })
  expect(args.direction).toBeUndefined()
  expect(args.exclude_reference_ids).toBeUndefined()
  await button('Edit task').click()
  // Each side of the switch keeps its own list.
  await button('Slopless picks').click()
  await expect(summary).toHaveText('4 to choose from · 1 left out')
  await button('Generate brief').click()
  await expect(dialog.locator('.project-previews img')).toHaveCount(4)
  await expect(dialog).not.toContainText('North Office')
})

test('switching preview pages keeps chosen IDs and changing projects clears them', async ({
  page,
}) => {
  const library = examples()
  library.references = library.references.map((r, i) => ({
    ...r,
    project: 'Studio site',
    title: i === 6 ? 'A'.repeat(100) : r.title,
  }))
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { ...library, settings: { ...initialSettings(), revision: 1 } } }),
  )
  await page.goto('/')
  await page.getByRole('button', { name: 'Build brief', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const button = (name: string) => dialog.getByRole('button', { name, exact: true })
  const project = dialog.getByRole('combobox', { name: 'Project', exact: true })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await project.selectOption('Studio site')
  await expect(button('Play rotation')).toBeVisible()
  const gallery = dialog.locator('.infinite-menu')
  const current = gallery.locator('h3')
  await expect(gallery.locator('.infinite-menu-info')).toHaveAttribute('data-moving', 'false')
  await gallery.focus()
  const titles = library.references.map((r) => r.title)
  await expect(current).toHaveText(titles[0])
  for (const title of [...titles.slice(1), titles[0]]) {
    await page.keyboard.press('ArrowRight')
    await expect(current).toHaveText(title)
  }
  await page.keyboard.press('ArrowLeft')
  await expect(current).toHaveText(titles.at(-1)!)
  await page.keyboard.press('ArrowRight')
  await expect(current).toHaveText(titles[0])
  await dialog.getByLabel('What are you designing?').fill('An AI recorder')
  await button('I’ll pick').click()
  await button('Next').click()
  await button('Select North Office').click()
  const filter = dialog.getByLabel('Filter available references')
  await filter.fill('forma')
  await button('Select Forma Studio').click()
  await expect(dialog.locator('.reference-picker summary')).toHaveText('2 picked')
  await button('Generate brief').click()
  await dialog.locator('summary').filter({ hasText: 'References' }).click()
  await expect(dialog.locator('.recommendation h4')).toHaveText(['North Office', 'Forma Studio'])
  await button('Edit task').click()
  await button('Slopless picks').click()
  await button('Generate brief').click()
  await expect(dialog.locator('.project-previews img')).toHaveCount(6)
  await dialog.locator('summary').filter({ hasText: 'Project previews' }).click()
  await button('Next').click()
  await expect(dialog.locator('.project-previews img')).toHaveCount(3)
  const args = await dialog.locator('.brief code').textContent()
  expect(args).toContain('"offset":6')
  await button('Previous').click()
  await button('Edit task').click()
  await project.selectOption('Field journal')
  await button('Generate brief').click()
  await expect(dialog).toContainText('No matching references')
  await expect(dialog.locator('img:not(.paper-icon)')).toHaveCount(0)
})

test('closing the brief keeps its choices until the project changes or the page reloads', async ({
  page,
}) => {
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { ...examples(), settings: { ...initialSettings(), revision: 1 } } }),
  )
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const dialog = page.getByRole('dialog')
  const project = dialog.getByRole('combobox', { name: 'Project', exact: true })
  const summary = dialog.locator('.reference-picker summary')
  await button('Build brief').click()
  await project.selectOption('Studio site')
  await summary.click()
  await button('Use North Office').click()
  await button('I’ll pick').click()
  await button('Select Forma Studio').click()
  await button('Slopless picks').click()
  await button('Close').click()
  await button('Build brief').click()
  await expect(project).toHaveValue('Studio site')
  await expect(summary).toHaveText('4 to choose from · 1 left out')
  await button('I’ll pick').click()
  await expect(summary).toHaveText('1 picked')
  await button('Slopless picks').click()
  await dialog.getByLabel('What are you designing?').fill('An AI recorder')
  await button('Generate brief').click()
  // The preview browser retains the exclusion, but unselected candidates stay out of chat.
  await expect(dialog.locator('.project-previews')).toContainText('Forma Studio')
  await expect(dialog.locator('.project-previews')).not.toContainText('North Office')
  await expect(dialog.locator('#brief-text')).not.toContainText('Forma Studio')
  await expect(dialog.locator('#brief-text')).not.toContainText('North Office')
  await button('Edit task').click()
  await project.selectOption('Field journal')
  await project.selectOption('Studio site')
  await expect(summary).toHaveText('5 to choose from')
  await button('Close').click()
  await button('Build brief').click()
  await project.selectOption('Studio site')
  await expect(summary).toHaveText('5 to choose from')
  await summary.click()
  await button('Use North Office').click()
  await page.reload()
  await button('Build brief').click()
  await project.selectOption('Studio site')
  await expect(summary).toHaveText('5 to choose from')
})

test('direction images are listed apart and join a brief only when selected', async ({ page }) => {
  const settings = initialSettings()
  settings.revision = 1
  settings.directions[0].picks = [{ id: 'example-wilder', focus: ['Typography'] }]
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { ...examples(), settings } }),
  )
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Build brief').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('combobox', { name: 'Project', exact: true }).selectOption('Studio site')
  await button('I’ll pick').click()
  const shared = dialog.getByRole('group', { name: 'From your House style direction' })
  await expect(shared.locator('.pick-row')).toHaveCount(1)
  await expect(shared).toContainText('Wildland Journal')
  await shared.scrollIntoViewIfNeeded()
  await dialog.screenshot({ path: 'test-results/shared-picks.png' })
  await button('Slopless picks').click()
  await expect(shared).toHaveCount(0)
  await dialog.getByLabel('What are you designing?').fill('Editorial typography')
  await button('Generate brief').click()
  await expect(dialog.locator('#brief-text')).not.toContainText('Wildland Journal')
  await button('Edit task').click()
  await button('I’ll pick').click()
  await button('Select Wildland Journal').click()
  await button('Generate brief').click()
  await expect(dialog.locator('#brief-text')).toContainText('Wildland Journal')
})

test('the brief still works when the browser cannot draw the gallery', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null
  })
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { ...examples(), settings: { ...initialSettings(), revision: 1 } } }),
  )
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Build brief').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('combobox', { name: 'Project', exact: true }).selectOption('Studio site')
  await expect(dialog).toContainText('Use the References list instead.')
  await button('I’ll pick').click()
  await button('Select Forma Studio').click()
  await expect(dialog.locator('.reference-picker summary')).toHaveText('1 picked')
})

test('a single project stays flat until a second project is created', async ({ page }) => {
  const library = examples()
  const projects = ['Studio site']
  const references = library.references.filter((r) => r.project === projects[0])
  await page.route('**/api/library', async (route) => {
    if (route.request().method() === 'POST') {
      const { name } = route.request().postDataJSON()
      projects.push(name)
      return route.fulfill({ json: { name } })
    }
    return route.fulfill({
      json: { projects, references, settings: { ...initialSettings(), revision: 1 } },
    })
  })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(button('Open Forma Studio')).toBeVisible()
  await expect(page.locator('.folder')).toHaveCount(0)
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(button('New project')).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
  await button('Hide sidebar').click()
  await button('New project').click()
  await page.getByLabel('Project name').fill('Empty')
  await button('Create project').click()
  await button('Back to Library').click()
  await expect(button('Open Empty folder')).toHaveAccessibleDescription('0 references')
  await expect(page.locator('.folder')).toHaveCount(2)
  await button('Open Empty folder').click()
  await expect(page.getByText('Add your first reference')).toBeVisible()
})

test('project creation preserves uploads and edits, including cancellation and retries', async ({
  page,
}) => {
  await page.goto('/')
  const skip = page.getByText('Skip to library')
  await skip
    .or(page.getByRole('button', { name: 'New project', exact: true }))
    .first()
    .waitFor()
  if (await skip.isVisible()) await skip.click()
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Add reference').click()
  await page.getByLabel('Choose screenshot').setInputFiles('public/examples/wilder.jpg')
  const title = page.getByLabel('Title', { exact: true })
  const note = page.getByLabel('Designer note')
  await title.fill('Preserved upload')
  await note.fill('Keep this note')
  const project = page.getByRole('combobox', { name: 'Project', exact: true })
  const previous = await project.inputValue()
  const create = () => project.selectOption({ label: '+ New project…' })
  await create()
  const field = page.getByLabel('Project name')
  await expect(field).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(project).toHaveValue(previous)
  await create()
  await field.fill(previous)
  await button('Create project').click()
  await expect(page.getByText('That project already exists.')).toBeVisible()
  await field.fill('New collection')
  await button('Create project').click()
  await expect(project).toHaveValue('New collection')
  await expect(title).toHaveValue('Preserved upload')
  await expect(note).toHaveValue('Keep this note')
  await button('Save reference').click()
  await button('Open Preserved upload').click()
  await note.fill('Changed note')
  await create()
  await field.fill('Moved collection')
  await field.press('Enter')
  await expect(project).toHaveValue('Moved collection')
  await expect(note).toHaveValue('Changed note')
  await button('Save changes').click()
  await expect(page.getByText('Changes saved')).toBeVisible()
  await page.reload()
  await expect(button('Open New collection folder')).toHaveAccessibleDescription('0 references')
  await button('Open Moved collection folder').click()
  await button('Open Preserved upload').click()
  await expect(note).toHaveValue('Changed note')
})

test('rename and delete a project while keeping its references', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.addInitScript(() => localStorage.setItem('slopless-guide-v1-local', 'yes'))
  await page.goto('/')
  await button('New project').click()
  const field = page.getByLabel('Project name')
  await field.fill('First name')
  await button('Create project').click()
  await button('Edit project').click()
  await field.fill('Second name')
  await button('Save changes').click()
  await expect(page.getByRole('heading', { name: 'Second name' })).toBeVisible()
  await button('Add reference').click()
  await page.getByLabel('Choose screenshot').setInputFiles('public/examples/forma.jpg')
  await page.getByLabel('Title', { exact: true }).fill('A saved reference')
  await button('Save reference').click()
  await expect(button('Open A saved reference')).toBeVisible()
  await button('Back to Library').click()
  await button('New project').click()
  await field.fill('Destination')
  await button('Create project').click()
  await button('Back to Library').click()
  await button('Open Second name folder').click()
  await page.setViewportSize({ width: 390, height: 844 })
  await button('Edit project').click()
  await page.screenshot({ path: 'test-results/edit-project.png' })
  await button('Delete project').click()
  await expect(page.getByRole('radio', { name: 'Keep references' })).toBeChecked()
  await page.getByRole('radio', { name: 'Move references' }).check()
  await expect(button('Move and delete project')).toBeDisabled()
  await page.getByLabel('Move 1 reference to').selectOption('Destination')
  await page.screenshot({ path: 'test-results/delete-project.png' })
  await button('Move and delete project').click()
  await expect(page.getByText('Project deleted')).toBeVisible()
  await page.reload()
  await expect(button('Open Destination folder')).toBeVisible()
  await expect(button('Open Second name folder')).toHaveCount(0)
  await button('Open Destination folder').click()
  await expect(button('Open A saved reference')).toBeVisible()
})

test('keep by default, then review before permanently deleting a project', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('slopless-guide-v1-local', 'yes'))
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('New project').click()
  await page.getByLabel('Project name').fill('Temporary project')
  await button('Create project').click()
  await expect(page.getByLabel('Design direction')).toBeVisible()
  await expect(page.getByText('Briefs use your workspace default.')).toBeVisible()
  await button('Add reference').click()
  await page.getByLabel('Choose screenshot').setInputFiles('public/examples/forma.jpg')
  await page.getByLabel('Title', { exact: true }).fill('Temporary image')
  await button('Save reference').click()
  await expect(button('Open Temporary image')).toBeVisible()
  await button('Edit project').click()
  await button('Delete project').click()
  await page.screenshot({ path: 'test-results/keep-project.png' })
  await button('Delete project, keep references').click()
  await button('Open Unfiled folder').click()
  await expect(button('Open Temporary image')).toBeVisible()
  await button('Edit project').click()
  await button('Delete project').click()
  await page.getByRole('radio', { name: 'Delete everything' }).check()
  await button('Review deletion').click()
  await expect(button('Permanently delete')).toBeVisible()
  await button('Back').click()
  await button('Review deletion').click()
  await button('Permanently delete').click()
  await expect(page.getByText('Project deleted')).toBeVisible()
  await page.reload()
  await expect(button('New project')).toBeVisible()
  await expect(button('Open Unfiled folder')).toHaveCount(0)
  await page.getByLabel('Search references').fill('Temporary image')
  await expect(page.getByText('No matches', { exact: true })).toBeVisible()
})

test('the native file chooser accepts several images and saves each in the chosen project', async ({
  page,
}) => {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const skip = page.getByText('Skip to library')
  await skip.or(button('New project')).first().waitFor()
  if (await skip.isVisible()) await skip.click()
  await button('New project').click()
  await page.getByLabel('Project name').fill('Folder import')
  await button('Create project').click()
  await button('Add reference').first().click()
  const choosing = page.waitForEvent('filechooser')
  await page.getByLabel('Choose screenshot').click()
  const chooser = await choosing
  expect(chooser.isMultiple()).toBe(true)
  await chooser.setFiles([
    'public/examples/forma.jpg',
    'public/examples/wilder.jpg',
    'README.md', // Unsupported file alongside two allowed images.
  ])
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Skipped 1')
  await expect(page.getByText('2 files selected')).toBeVisible()
  await page.getByLabel('Designer note').fill('Folder import note')
  await button('Save 2 references').click()
  await expect(button('Open forma')).toBeVisible()
  await expect(button('Open wilder')).toBeVisible()
  await page.reload()
  await expect(button('Open Folder import folder')).toHaveAccessibleDescription('2 references')
  await page.getByLabel('Search references').fill('Folder import note')
  await expect(page.locator('.ref')).toHaveCount(2)
})

test('retrying a batch only uploads the failed files', async ({ page }) => {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const skip = page.getByText('Skip to library')
  await skip.or(button('Add reference')).first().waitFor()
  if (await skip.isVisible()) await skip.click()
  await button('Add reference').first().click()
  await page
    .getByLabel('Choose screenshot')
    .setInputFiles([
      'public/examples/archive.jpg',
      'public/examples/north.jpg',
      'public/examples/tidal.jpg',
    ])
  let requests = 0
  await page.route('**/api/library', (route) => {
    if (route.request().method() === 'POST' && ++requests === 2)
      return route.fulfill({ status: 503, json: { error: 'Please retry.' } })
    return route.continue()
  })
  await button('Save 3 references').click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('2 saved. 1 failed')
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('north')
  await button('Save reference').click()
  await expect(page.getByRole('dialog')).toBeHidden()
  expect(requests).toBe(4)
  for (const title of ['archive', 'north', 'tidal'])
    await expect(button('Open ' + title)).toBeVisible()
})

test('the project tree traces a line to the open project and fits narrow and wide sidebars', async ({
  page,
}) => {
  const library = { ...examples(), settings: { ...initialSettings(), revision: 1 } }
  library.projects.push('A project with a very long name that cannot fit')
  await page.route('**/api/library', (route) => route.fulfill({ json: library }))
  await page.goto('/')
  const tree = page.locator('#library-sidebar .branch-tree')
  const rows = tree.getByRole('button')
  const traced = () =>
    tree
      .locator('.branch-reach')
      .evaluateAll((lines) => lines.map((el) => parseFloat(getComputedStyle(el).strokeDashoffset)))
  await expect(rows).toHaveCount(4)
  expect((await traced()).every((offset) => offset > 0)).toBe(true)
  for (const i of [1, 2]) {
    await rows.nth(i).click()
    await expect(rows.nth(i)).toHaveAttribute('aria-current', 'page')
    await expect.poll(async () => (await traced()).indexOf(0)).toBe(i)
    expect((await traced()).filter((offset) => offset === 0)).toHaveLength(1)
  }
  for (const height of [700, 900]) {
    await page.setViewportSize({ width: 1280, height })
    for (const width of [220, 420]) {
      await page.addStyleTag({ content: `#library-sidebar { width: ${width}px }` })
      const fits = await tree.evaluate((el) => {
        const edge = el.closest('nav')!.getBoundingClientRect().right
        return Array.from(el.querySelectorAll('button'), (button) => ({
          height: button.getBoundingClientRect().height,
          inside:
            button.getBoundingClientRect().right <= edge &&
            button.lastElementChild!.getBoundingClientRect().right <= edge,
        }))
      })
      expect(fits).toEqual(Array(4).fill({ height: 35, inside: true }))
    }
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await expect(page.locator('dialog .branch').first()).toHaveCSS('height', '44px')
})

test('the sidebar project list collapses, stays collapsed and opens for a new project', async ({
  page,
}) => {
  const library = { ...examples(), settings: { ...initialSettings(), revision: 1 } }
  await page.route('**/api/library', (route) =>
    route.fulfill({
      json: route.request().method() === 'POST' ? { name: 'Winter launch' } : library,
    }),
  )
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'Main' })
  const toggle = nav.getByRole('button', { name: 'Projects', exact: true })
  const first = nav.getByRole('button', { name: /Studio site/ })
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(first).toBeVisible()
  await toggle.focus()
  await page.keyboard.press('Enter')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(first).toHaveCount(0)
  await page.reload()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(first).toHaveCount(0)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.click()
  await expect(first).toBeVisible()
  await toggle.click()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.setViewportSize({ width: 1280, height: 850 })
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await nav.getByRole('button', { name: 'Create project from sidebar' }).click()
  await page.getByLabel('Project name').fill('Winter launch')
  await page.getByRole('button', { name: 'Create project', exact: true }).click()
  await expect(nav.getByRole('button', { name: /Winter launch/ })).toBeVisible()
})

test('the logo and account stay in view while a short window scrolls the menu', async ({
  page,
}) => {
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { ...examples(), settings: { ...initialSettings(), revision: 1 } } }),
  )
  await page.setViewportSize({ width: 1280, height: 520 })
  await page.goto('/')
  const sidebar = page.locator('#library-sidebar')
  const menu = sidebar.locator('.menu')
  const connect = sidebar.getByRole('button', { name: 'Connect AI tools' })
  await expect(menu).toHaveAttribute('data-below')
  await expect(menu).not.toHaveAttribute('data-above')
  await expect(connect).not.toBeInViewport()
  await connect.focus()
  await expect(connect).toBeInViewport({ ratio: 1 })
  await expect(menu).toHaveAttribute('data-above')
  for (const name of ['Slopless home', 'Workspace'])
    await expect(sidebar.getByRole('button', { name })).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 1280, height: 1100 })
  await expect(menu).not.toHaveAttribute('data-below')
  await expect(menu).not.toHaveAttribute('data-above')
})

test('the sidebar floats off the edges and resizes within its limits', async ({ page }) => {
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { ...examples(), settings: { ...initialSettings(), revision: 1 } } }),
  )
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const sidebar = page.locator('#library-sidebar')
  const handle = page.getByRole('separator', { name: 'Resize sidebar' })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const width = () => sidebar.evaluate((el) => el.getBoundingClientRect().width)
  const drag = async (by: number) => {
    const x = 12 + (await width()) + 1
    await page.mouse.move(x, 400)
    await page.mouse.down()
    await page.mouse.move(x + by / 2, 420)
    await page.mouse.move(x + by, 420)
    await page.mouse.up()
  }
  await expect(sidebar).toBeVisible()
  const initial = await width()
  expect(await sidebar.boundingBox()).toMatchObject({ x: 12, y: 12, height: 876 })
  await drag(60)
  expect(await width()).toBeCloseTo(initial + 60, 0)
  await expect(handle).toHaveAttribute('aria-valuenow', String(Math.round(await width())))
  expect(await page.locator('main').evaluate((el) => el.getBoundingClientRect().left)).toBe(
    12 + (await width()),
  )
  await drag(900)
  expect(await width()).toBe(420)
  await page.reload()
  await expect(sidebar).toHaveCSS('width', '420px')

  // A saved width gives way in a smaller window and comes back in a larger one.
  await page.setViewportSize({ width: 860, height: 900 })
  expect(await width()).toBeCloseTo(860 * 0.33, 0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(860)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(handle).toBeHidden()
  await page.setViewportSize({ width: 1440, height: 900 })
  expect(await width()).toBe(420)

  await button('Hide sidebar').click()
  await expect(handle).toBeHidden()
  await expect(sidebar).toBeHidden()
  await button('Show sidebar').click()
  expect(await width()).toBe(420)

  await drag(-900)
  expect(await width()).toBe(220)
  const tag = await page.locator('.rail-top .beta-tag').boundingBox()
  const hide = await button('Hide sidebar').boundingBox()
  expect(tag!.x + tag!.width).toBeLessThanOrEqual(hide!.x)
  expect(await sidebar.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)

  await handle.focus()
  await page.keyboard.press('ArrowRight')
  expect(await width()).toBe(236)
  await page.keyboard.press('End')
  expect(await width()).toBe(420)
  await handle.dblclick()
  expect(await width()).toBe(initial)
  await page.reload()
  await expect(sidebar).toBeVisible()
  expect(await width()).toBe(initial)
})
