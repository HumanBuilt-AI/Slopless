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
    cover: 2,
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
  const covers: object[] = []
  await page.route('**/api/library?history', (route) => {
    const a = route.request().postDataJSON()
    if (a.action === 'image') {
      covers.push(a)
      return route.fulfill({ path: 'public/examples/offset.jpg', contentType: 'image/jpeg' })
    }
    if (a.action === 'save') {
      session.choice = a.choice
      session.version++
      return route.fulfill({ json: { ok: true } })
    }
    return route.fulfill({ json: a.action === 'list' ? [session] : session })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Work', exact: true }).click()
  // The gallery leads with a small copy of the chosen attempt.
  await expect(page.locator('.ch-cover img')).toBeVisible()
  expect(covers).toEqual([{ action: 'image', id: session.id, attempt: 2, small: true }])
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

for (const name of ['Claude', 'Gemini'])
  test(
    'monitor and stop a ' + name + ' session without starting another request',
    async ({ page }) => {
      const s = {
        id: '86ed2bd5-0c14-4ebd-bbff-95e32ecb7710',
        task: 'A botanical print',
        project: 'Garden',
        created: Date.now(),
        phase: 'ready',
        version: 1,
        events: [] as object[],
        winner: null,
        choice: null,
        brief: {
          provider: 'openai',
          direction: 'Master',
          references: [],
          text: 'Botanical print',
          max_calls: 3,
          expires: Date.now() + 3600000,
          autonomous:
            name === 'Gemini'
              ? {
                  model: 'gemini-3.6-flash',
                  director_provider: 'gemini',
                  director_requests: 4,
                  director_estimate_usd: 0.02,
                  image_attempts: 3,
                  image_estimate_usd: 0.3,
                }
              : {
                  model: 'claude-test',
                  claude_requests: 4,
                  image_attempts: 3,
                  claude_estimate_usd: 0.08,
                  image_estimate_usd: 0.3,
                },
        },
      }
      await page.route('**/api/library', (r) =>
        r.fulfill({ json: { ...examples(), settings: { ...initialSettings(), revision: 1 } } }),
      )
      let stops = 0
      await page.route('**/api/library?history', (r) => {
        const a = r.request().postDataJSON()
        if (a.action === 'stop_autonomous') {
          expect(a.id).toBe(s.id)
          stops++
          s.phase = 'stopped'
          s.version++
          return r.fulfill({ json: { ok: true } })
        }
        return r.fulfill({ json: a.action === 'list' ? [s] : s })
      })
      await page.clock.install()
      await page.goto('/')
      await page.getByRole('button', { name: 'Work', exact: true }).click()
      await page.getByRole('button', { name: /A botanical print/ }).click()
      await page.getByText(/Background run ·/).click()
      await expect(page.getByText('4 ' + name + ' requests')).toBeVisible()
      await page.setViewportSize({ width: 375, height: 812 })
      await expect(page.getByText(/You can close this page/)).toBeVisible()
      expect(await page.locator('.ch').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(
        true,
      )
      s.events.push({ kind: 'request', attempt: 1, name: 'Ink', prompt: 'A linocut' })
      s.phase = 'generating'
      s.version++
      await page.clock.fastForward(10001)
      await expect(page.getByText(/Generating attempt 1/)).toBeVisible()
      s.phase = 'review'
      s.version++
      await page.clock.fastForward(10001)
      await expect(page.getByText(name + ' is reviewing attempt 1')).toBeVisible()
      page.once('dialog', (dialog) => dialog.accept())
      await page.getByRole('button', { name: 'Stop run' }).click()
      await expect(page.getByText('Run stopped.')).toBeVisible()
      expect(stops).toBe(1)
      await expect(page.getByRole('button', { name: 'Stop run' })).toHaveCount(0)
    },
  )

test('add a finished piece from the app and delete it', async ({ page }) => {
  await page.goto('/')
  await page
    .getByRole('button', { name: 'Skip' })
    .click({ timeout: 3000 })
    .catch(() => {})
  await page.getByRole('button', { name: 'Work', exact: true }).click()
  await page.getByRole('button', { name: 'Add finished piece' }).click()
  await page.getByLabel('Image').setInputFiles('public/examples/offset.jpg')
  await page.getByLabel('What is it?').fill('Listening party post')
  await page.locator('.ch select').selectOption('Studio site')
  await page.getByLabel('Note (optional)').fill('Real type over the artwork')
  await page.getByRole('button', { name: 'Save to Work' }).click()
  await expect(page.getByRole('heading', { name: 'Listening party post' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Listening party post' })).toBeVisible()
  await expect(page.getByText('Real type over the artwork')).toBeVisible()
  await page.setViewportSize({ width: 375, height: 812 })
  expect(await page.locator('.ch').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(
    true,
  )
  await page.getByRole('button', { name: 'All sessions' }).click()
  await expect(page.locator('.ch-cover img')).toBeVisible()
  await page.getByRole('button', { name: /Listening party post.*Finished piece/ }).click()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Delete piece' }).click()
  await expect(page.getByText('Keep the ideas you almost chose.')).toBeVisible()
})
