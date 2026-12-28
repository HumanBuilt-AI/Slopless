import { test, expect } from '@playwright/test'
import { examples } from '../src/lib/examples'
import { initialSettings } from '../src/lib/directions'

test('setup credits saved work, opens the current default and hands off the same brief', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  let scope = 'designer-a'
  const library = examples()
  let settings = initialSettings()
  settings.revision = 1
  const original = settings.directions[0]
  settings.directions.push({ ...original, id: 'print', name: 'Print' })
  settings.defaultId = 'print'
  settings.assignments = [{ project: library.projects[0], directionId: original.id }]
  settings.gutCheck = { version: 1, enabled: true, votes: [1, 1, 2, 1, 1, 0, 1, 1, 2, 1, 1, 0] }
  let fail = true
  const personal = {
    ...library.references[0],
    example: undefined,
    project: library.projects[0],
    id: 'custom-id',
    title: 'Studio index',
    note: 'Borrow the spacing.',
  }
  await page.route('**/api/library?image=*', (route) =>
    route.fulfill({ path: 'public/examples/forma.jpg' }),
  )
  await page.route('**/api/library', (route) => {
    const req = route.request()
    if (req.method() === 'GET')
      return route.fulfill({ json: { ...library, settings, setupScope: scope } })
    if (req.headers()['content-type']?.startsWith('multipart')) {
      library.references.unshift(personal)
      return route.fulfill({ json: personal })
    }
    expect(req.postDataJSON().action).toBe('directions')
    if (fail) {
      fail = false
      return route.fulfill({ status: 409, json: { error: 'Retry saving your changes.' } })
    }
    settings = req.postDataJSON().settings
    settings.revision++
    return route.fulfill({ json: settings })
  })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const rail = page.getByRole('region', { name: 'Setup progress' })
  const setup = page.locator('.setup')
  await page.goto('/')
  await expect(rail).toContainText('0/3')
  await expect(rail.getByRole('button')).toHaveCount(2)
  await page.screenshot({ path: 'test-results/setup-compact.jpg' })
  await rail.getByRole('progressbar').hover()
  await expect(rail.getByRole('button')).toHaveCount(4)
  await page.mouse.move(0, 0)
  await expect(rail.getByRole('button')).toHaveCount(2)
  await rail.getByRole('button').first().press('Enter')
  await expect(rail.getByRole('button')).toHaveCount(4)
  await page.screenshot({ path: 'test-results/setup-rail.jpg' })
  await button('Setup, Add a reference').click()
  await button('Close').click()
  await expect(rail).toContainText('0/3')
  await button('Get started').click()
  await expect(button('Preview brief')).toBeDisabled()
  await expect(setup).toContainText('“Print”')
  await expect(button('Add photo')).toHaveCount(0)
  await button('Add image').click()
  await page.getByLabel('Choose screenshot').setInputFiles('public/examples/forma.jpg')
  await button('Save reference').click()
  await expect(setup).toContainText('1 of 3')
  await button('Edit style').click()
  await expect(page.getByLabel('Direction name')).toHaveValue('Print')
  await page.getByLabel('What do you like?').fill('Big type')
  await button('Save direction').click()
  await expect(page.getByText('Retry saving your changes.')).toContainText('Retry saving')
  await button('Cancel').click()
  await expect(setup).toContainText('1 of 3')
  await button('Edit style').click()
  await page.getByLabel('What do you like?').fill('Big type')
  await button('Save direction').click()
  await expect(setup).toContainText('2 of 3')
  await page.reload()
  await expect(rail).toContainText('2/3')
  await button('Get started').click()
  await page.screenshot({ path: 'test-results/setup-desktop.jpg' })
  await button('Preview brief').click()
  await expect(button('I’ll pick')).toHaveAttribute('aria-pressed', 'true')
  await page.getByLabel('What are you designing?').fill('Exclude Studio index')
  await button('Generate brief').click()
  await expect(page.locator('dialog [role=alert]')).toContainText('also excluded')
  await button('Close').click()
  await expect(setup).toContainText('2 of 3')
  await button('Preview brief').click()
  await page.getByLabel('What are you designing?').fill('Private portfolio task')
  await button('Generate brief').click()
  const result = page.locator('.brief')
  await expect(result).toContainText('House style · Project setting')
  await expect(result).toContainText('Borrow the spacing.')
  // Gut Check guides only the default direction, and this project uses another one.
  await expect(result).not.toContainText('soft gradient backgrounds')
  await result.getByText('Test with your agent').click()
  await result.getByRole('button', { name: 'Copy test prompt' }).click()
  const prompt = await page.evaluate(() => navigator.clipboard.readText())
  for (const phrase of [
    'read-only',
    'Private portfolio task',
    personal.project,
    personal.id,
    'expected_library',
    'Do not perform',
  ])
    expect(prompt).toContain(phrase)
  await button('Close').click()
  await expect(setup).toContainText('3 of 3')
  await expect(setup.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '3')
  await expect(setup.locator('.setup-meter path')).toBeVisible()
  await page.reload()
  // Once setup is done, Get started moves to the account menu.
  await expect(button('Workspace')).toBeVisible()
  await expect(rail).toHaveCount(0)
  await expect(button('Get started')).toHaveCount(0)
  await button('Workspace').click()
  await button('Get started').click()
  await expect(setup).toContainText('Slopless is set up')
  const saved = JSON.stringify(settings)
  const meter = setup.getByRole('progressbar')
  const sidebar = page.getByRole('region', { name: 'Setup replay' })
  await button('Replay setup').click()
  await sidebar.getByRole('button').click()
  await expect(sidebar).toHaveCount(0)
  await expect(meter).toHaveAttribute('aria-valuenow', '3')
  await button('Replay setup').click()
  for (const value of ['0', '1', '2', '3']) {
    const rows = sidebar.getByRole('listitem')
    await expect(rows).toHaveCount(3)
    await expect(rows.last()).toBeInViewport()
    await expect(sidebar.locator('.setup-mark svg')).toHaveCount(Number(value))
    if (Number(value) < 3)
      await expect(rows.nth(Number(value))).toHaveAttribute('aria-current', 'step')
    await expect(sidebar.getByRole('progressbar')).toHaveAttribute('aria-valuenow', value)
    await expect(meter).toHaveAttribute('aria-valuenow', value)
  }
  await expect(sidebar).toHaveCount(0)
  await page.setViewportSize({ width: 375, height: 812 })
  await button('Replay setup').click()
  await expect(meter).toHaveAttribute('aria-valuenow', '0')
  await expect(button('Edit style')).toBeDisabled()
  await button('Stop replay').click()
  await expect(meter).toHaveAttribute('aria-valuenow', '3')
  await button('Replay setup').click()
  for (const value of ['0', '1', '2', '3']) {
    await expect(meter).toHaveAttribute('aria-valuenow', value)
    await expect(setup.locator('.setup-mark svg')).toHaveCount(Number(value))
  }
  await expect(button('Replay setup')).toBeVisible()
  await expect(button('Edit style')).toBeEnabled()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  expect(JSON.stringify(settings)).toBe(saved)
  await page.setViewportSize({ width: 1280, height: 720 })
  const storage = await page.evaluate(() =>
    Object.entries(localStorage).filter(([k]) => k.startsWith('slopless-setup')),
  )
  expect(storage).toEqual([['slopless-setup-v1-designer-a-preview', '1']])
  scope = 'designer-b'
  await page.reload()
  await expect(rail).toContainText('2/3')
})
test('setup reminder hides and restores on mobile and ignores starter-only briefs', async ({
  page,
}) => {
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { ...examples(), settings: { ...initialSettings(), revision: 1 } } }),
  )
  await page.setViewportSize({ width: 375, height: 812 })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.goto('/')
  await button('Build brief').click()
  await page.getByLabel('What are you designing?').fill('Studio site')
  await button('Generate brief').click()
  await button('Close').click()
  await button('Open navigation').click()
  await button('Get started').click()
  await page.screenshot({ path: 'test-results/setup-phone.jpg' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  await expect(page.locator('.setup')).toContainText('0 of 3')
  await button('Hide setup from sidebar').click()
  await page.reload()
  await button('Open navigation').click()
  await expect(page.getByRole('region', { name: 'Setup progress' })).toHaveCount(0)
  await button('Workspace').click()
  await button('Get started').click()
  await button('Show setup in sidebar').click()
  await page.reload()
  await button('Open navigation').click()
  await button('Setup, Add a reference').click()
  await expect(page.getByRole('dialog', { name: 'Add reference' })).toBeVisible()
})

test('setup meter credits style before a reference and opens on touch', async ({ browser }) => {
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 375, height: 812 } })
  const settings = initialSettings()
  settings.directions[0].prefer = 'Large type'
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { ...examples(), settings: { ...settings, revision: 1 } } }),
  )
  await page.goto('/')
  await page.getByRole('button', { name: 'Open navigation' }).tap()
  const rail = page.locator('.setup-reminder:visible')
  await rail.getByRole('progressbar').tap()
  await expect(rail.getByRole('button')).toHaveCount(4)
  await expect(rail.locator('circle[data-done=true]')).toHaveCount(1)
  await expect(rail.locator('circle').nth(1)).toHaveAttribute('data-done', 'true')
  await page.close()
})
