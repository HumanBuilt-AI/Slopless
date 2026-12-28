import { expect, test } from '@playwright/test'
import { examples } from '../src/lib/examples'
import { initialSettings } from '../src/lib/directions'

test('compare a refinement, save a human pick and revisit it on mobile', async ({ page }) => {
  const session = {
    id: 'd95160a5-1650-4c90-8549-a73d1b539f6f',
    task: 'A poster for pea shoots',
    project: 'Garden',
    created: Date.now(),
    winner: 2,
    phase: 'budget_reached',
    version: 4,
    brief: {
      direction: 'Master',
      references: [{ id: 'a', title: 'Plant' }],
      text: 'Pea shoot subscription',
      provider: 'openai',
      max_calls: 2,
    },
    events: [1, 2].flatMap((n) => [
      {
        kind: 'request',
        attempt: n,
        prompt: 'Warm window light',
        name: n === 1 ? 'Skyline' : 'Warmer sky',
        from: n === 2 ? 1 : undefined,
      },
      { kind: 'image', attempt: n, model: 'sample', estimate: null },
      {
        kind: 'review',
        attempt: n,
        score: 84 + n,
        eligible: true,
        observation: 'Clean crop',
        preserve: 'Scale',
        change: 'More contrast',
        scores: { taste: 87 },
        hard_failures: [],
      },
    ]),
    choice: null as null | { pick: number; revisit: number[]; reason: string; cost: number | null },
  }
  await page.route('**/api/library', (route) =>
    route.fulfill({ json: { ...examples(), settings: { ...initialSettings(), revision: 1 } } }),
  )
  await page.route('**/api/library?history', (route) => {
    const a = route.request().postDataJSON()
    if (a.action === 'image')
      return route.fulfill({ path: 'public/examples/offset.jpg', contentType: 'image/jpeg' })
    if (a.action === 'save') {
      session.choice = a.choice
      session.version++
      return route.fulfill({ json: { ok: true } })
    }
    return route.fulfill({ json: a.action === 'list' ? [session] : session })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Creative history' }).click()
  const open = () => page.getByRole('button', { name: /A poster for pea shoots/ }).click()
  await open()
  await page.getByRole('button', { name: 'Before and after' }).click()
  await expect(page.locator('.ch-stage img')).toHaveCount(2)
  await page.getByRole('button', { name: /Skyline/ }).click()
  await page.getByRole('button', { name: 'Choose as final' }).click()
  await page.getByLabel('Why this direction?').fill('Best at a distance')
  await page.getByRole('button', { name: 'Save decision' }).click()
  await expect(page.getByText('Decision saved')).toBeVisible()
  expect(session.choice?.pick).toBe(1)
  await page.getByRole('button', { name: 'All sessions' }).click()
  await page.setViewportSize({ width: 375, height: 812 })
  await open()
  await expect(page.getByLabel('Why this direction?')).toHaveValue('Best at a distance')
  await expect(page.getByRole('button', { name: /Skyline/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(await page.locator('.ch').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(
    true,
  )
})

test('add a finished piece from the app and delete it', async ({ page }) => {
  await page.goto('/')
  await page
    .getByRole('button', { name: 'Skip' })
    .click({ timeout: 3000 })
    .catch(() => {})
  await page.getByRole('button', { name: 'Creative history' }).click()
  await page.getByRole('button', { name: 'Add finished piece' }).click()
  await page.getByLabel('Image').setInputFiles('public/examples/offset.jpg')
  await page.getByLabel('What is it?').fill('Listening party post')
  await page.locator('.ch select').selectOption('Studio site')
  await page.getByLabel('Note (optional)').fill('Real type over the artwork')
  await page.getByRole('button', { name: 'Save to history' }).click()
  await expect(page.getByRole('heading', { name: 'Listening party post' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Listening party post' })).toBeVisible()
  await expect(page.getByText('Real type over the artwork')).toBeVisible()
  await page.setViewportSize({ width: 375, height: 812 })
  expect(await page.locator('.ch').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(
    true,
  )
  await page.getByRole('button', { name: 'All sessions' }).click()
  await page.getByRole('button', { name: /Listening party post.*Finished piece/ }).click()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Delete piece' }).click()
  await expect(page.getByText('Keep the ideas you almost chose.')).toBeVisible()
})
