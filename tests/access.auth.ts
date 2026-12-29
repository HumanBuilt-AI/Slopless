import { createHash } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { initialSettings } from '../src/lib/directions'

const email = 'designer@example.com'
const password = 'correct-horse-battery'
const user = { id: 'user-1', email, app_metadata: {}, user_metadata: {}, aud: 'authenticated' }
const session = {
  access_token: 'access',
  refresh_token: 'refresh',
  token_type: 'bearer',
  expires_in: 3600,
  user,
}

async function setup(page: Page, enabled = true) {
  const calls: string[] = []
  let profile: unknown
  await page.route('https://slopless-test.invalid/rest/v1/slo_profiles**', (route) => {
    const req = route.request()
    expect(req.headers().authorization).toBe('Bearer access')
    if (req.method() === 'POST') {
      const { owner, ...saved } = req.postDataJSON()
      expect(owner).toBe(user.id)
      expect(req.headers().prefer).toContain('return=representation')
      profile = saved
      return route.fulfill({ status: 201, json: saved })
    }
    return route.fulfill({ json: profile ? [profile] : [] })
  })
  await page.route('**/api/library', async (route) => {
    calls.push('library')
    expect(route.request().headers().authorization).toBe('Bearer access')
    await route.fulfill({ json: { projects: [], references: [], settings: initialSettings() } })
  })
  await page.route('https://slopless-test.invalid/auth/v1/**', async (route) => {
    const req = route.request(),
      url = new URL(req.url())
    const path = url.pathname.slice('/auth/v1/'.length)
    calls.push(path)
    if (path === 'settings')
      return route.fulfill({
        json: {
          disable_signup: !enabled,
          mailer_autoconfirm: false,
          external: { email: true, google: enabled, apple: enabled },
        },
      })
    if (path === 'authorize') {
      expect(url.searchParams.get('code_challenge')).toBeTruthy()
      const dest = new URL(url.searchParams.get('redirect_to')!)
      dest.searchParams.set('code', 'provider-code')
      return route.fulfill({ status: 302, headers: { location: dest.href } })
    }
    const body = req.postDataJSON()
    if (path === 'signup' || path === 'recover' || path === 'resend') {
      expect(body.email).toBe(email)
      expect(url.searchParams.get('redirect_to')).toBe('http://127.0.0.1:3219/')
      if (path !== 'resend') expect(body.code_challenge).toBeTruthy()
      return route.fulfill({ json: path === 'signup' ? user : {} })
    }
    if (path === 'user') {
      if (req.method() === 'PUT') expect(body.password).toBe(password)
      return route.fulfill({ json: user })
    }
    if (path === 'token') {
      if (url.searchParams.get('grant_type') === 'pkce') expect(body.code_verifier).toBeTruthy()
      else expect(body).toMatchObject({ email, password })
      return route.fulfill({ json: session })
    }
    return route.abort()
  })
  await page.goto('/')
  return calls
}

test('phone reveal preserves native autofill and masks on timeout, escape and blur', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await setup(page)
  const field = page.getByLabel('Password', { exact: true })
  await field.fill(password)
  const eye = page.getByRole('button', { name: 'Reveal password' })
  await eye.click()
  await expect(field).toHaveAttribute('type', 'text')
  await expect(field).toHaveAttribute('autocomplete', 'current-password')
  await page.getByRole('button', { name: 'Hide password' }).click()
  await expect(field).toHaveAttribute('type', 'password')
  await eye.click()
  await page.keyboard.press('Escape')
  await expect(field).toHaveAttribute('type', 'password')
  await eye.click()
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(field).toHaveAttribute('type', 'password')
  await eye.click()
  await expect(field).toHaveAttribute('type', 'password', { timeout: 7000 })
  await expect(field).toHaveValue(password)
  await expect(page.getByRole('button', { name: /copy/i })).toHaveCount(0)
})

test('signup, resend and verification open Quick Start once', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const calls = await setup(page)
  await page.getByText('Sign up', { exact: true }).click()
  await expect(page.getByText('Continue with Apple')).toBeVisible()
  await page.screenshot({ path: info.outputPath('signup.png') })
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByText('Create account', { exact: true }).click()
  await expect(page.getByText('Verify your email')).toBeVisible()
  await page.getByText('Resend verification email').click()
  await expect(page.getByRole('status')).toContainText('new verification')
  expect(calls).not.toContain('library')
  await page.goto('/?code=email-code')
  await expect(page.getByText('Skip to library')).toBeVisible()
  expect(calls.filter((x) => x === 'token')).toHaveLength(1)
  expect(page.url()).not.toContain('code=')
})

test('password recovery survives reload and blocks the library until the password changes', async ({
  page,
}, info) => {
  const calls = await setup(page)
  await expect(page.getByText('Continue with Google')).toBeVisible()
  await page.screenshot({ path: info.outputPath('login.png') })
  await page.getByText('Forgot password?').click()
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByText('Send reset link', { exact: true }).click()
  await expect(page.getByText('Check your email')).toBeVisible()
  await page.goto('/?code=recovery-code')
  await expect(page.getByText('Choose a new password')).toBeVisible()
  await page.reload()
  await page.getByLabel('New password', { exact: true }).fill(password)
  await page.getByLabel('Confirm new password', { exact: true }).fill('mismatch')
  await page.getByText('Update password', { exact: true }).click()
  await expect(page.getByRole('form').getByRole('alert')).toContainText('do not match')
  expect(calls).not.toContain('library')
  await page.getByLabel('Confirm new password', { exact: true }).fill(password)
  await page.getByText('Update password', { exact: true }).click()
  await expect(page.getByText('Password updated', { exact: true })).toBeVisible()
  await page.getByText('Continue', { exact: true }).click()
  await expect(page.getByText('Skip to library')).toBeVisible()
})
for (const provider of ['Google', 'Apple'])
  test(provider + ' starts OAuth and returns to the library', async ({ page }) => {
    await setup(page)
    const request = page.waitForRequest('**/authorize?**')
    await page.getByText('Continue with ' + provider).click()
    expect(new URL((await request).url()).searchParams.get('provider')).toBe(provider.toLowerCase())
    await expect(page.getByText('Skip to library')).toBeVisible()
  })
test('closed signup still supports password login and a canceled callback', async ({ page }) => {
  await setup(page, false)
  await page.goto('/?error=access_denied')
  await expect(page.getByRole('status')).toContainText('canceled')
  await expect(page.getByText('New account registration is currently closed.')).toBeVisible()
  await expect(page.getByText(/Continue with|Sign up/)).toHaveCount(0)
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByText('Sign in', { exact: true }).click()
  await expect(page.getByText('Skip to library')).toBeVisible()
})

test('a signed-in brief points Codex to the hosted library', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await setup(page)
  await page.getByText('Continue with Google').click()
  await page.getByText('Skip to library').click()
  await page.getByRole('button', { name: 'Build brief' }).click()
  const dialog = page.getByRole('dialog')
  const task = 'A quiet product photograph'
  await dialog.getByLabel('What are you designing?').fill(task)
  await dialog.getByRole('button', { name: 'Generate brief' }).click()
  await dialog.getByRole('button', { name: 'Copy for connected agent' }).click()
  await expect(dialog.getByRole('button', { name: 'Copied' })).toBeVisible()
  const prompt = await page.evaluate(() => navigator.clipboard.readText())
  expect(prompt).toContain('slopless_cloud')
  expect(prompt).not.toContain(session.refresh_token)
  expect(JSON.parse(prompt.slice(prompt.indexOf('{'), prompt.lastIndexOf('}') + 1))).toMatchObject({
    task,
    expected_library: 'hosted',
    expected_selection: { direction_id: 'master', match_ids: [], candidate_ids: [] },
  })
})

test('a link with no browser verifier cannot open a session', async ({ page }) => {
  const calls = await setup(page)
  await page.goto('/?code=unknown')
  await expect(page.getByRole('status')).toContainText('could not be verified')
  expect(page.url()).not.toContain('code=')
  expect(calls).not.toContain('library')
  await expect(page.getByText('Forgot password?')).toBeVisible()
})

test('social sign-in keeps the MCP consent request and never automatically approves it', async ({
  page,
}) => {
  const calls = await setup(page)
  const id = 'd476c699-792f-474a-998f-707f0130afc1'
  await page.route('**/oauth/authorizations/' + id, (route) =>
    route.fulfill({
      json: {
        authorization_id: id,
        client: { name: 'Test client' },
        user,
        scope: 'openid',
        redirect_uri: 'https://client.invalid/',
      },
    }),
  )
  await page.goto('/?authorization_id=' + id)
  await page.getByText('Continue with Google').click()
  await expect(page.getByText('Connect Test client?')).toBeVisible()
  await expect(page.getByText('Allow access')).toBeVisible()
  expect(calls).not.toContain('library')
})

test('private profile persists, updates the sidebar, and supports avatar removal', async ({
  page,
}, info) => {
  await setup(page)
  await page.getByText('Continue with Google').click()
  await page.getByText('Skip to library').click()
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Your account').click()
  await button('Account settings').click()
  await page.getByLabel('Display name').fill('Alex Parker')
  await page.getByLabel('What do you design?').fill('Editorial websites')
  await page.getByRole('textbox', { name: 'Bio', exact: true }).fill('Designer in Detroit')
  const photo = page.getByLabel('Profile photo')
  await photo.setInputFiles('src/app/icon.svg')
  await expect(page.locator('dialog [role=alert]')).toContainText('Choose a PNG')
  await photo.setInputFiles('public/examples/forma.jpg')
  await expect(button('Remove')).toBeVisible()
  await page.getByRole('dialog').screenshot({ path: info.outputPath('profile.png') })
  await button('Save profile').click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByRole('status')).toHaveText('Profile saved')
  await expect(button('Your account')).toContainText('Alex Parker')
  await expect(button('Your account').locator('img')).toHaveAttribute(
    'src',
    /^data:image\/jpeg;base64,/,
  )
  await page.reload()
  await button('Your account').click()
  await button('Account settings').click()
  await expect(page.getByRole('textbox', { name: 'Bio', exact: true })).toHaveValue(
    'Designer in Detroit',
  )
  await page.setViewportSize({ width: 375, height: 812 })
  await expect(
    page.getByRole('dialog').evaluate((e) => e.scrollWidth <= e.clientWidth),
  ).resolves.toBe(true)
  await page.screenshot({ path: info.outputPath('phone.png') })
  await button('Remove').click()
  await button('Save profile').click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByRole('status')).toHaveText('Profile saved')
  await button('Open navigation').click()
  await expect(button('Your account').locator('.avatar')).toHaveText('AP')
})

test('feedback is explicit, preserves failed drafts and only submits the selected category and message', async ({
  page,
}) => {
  let attempts = 0
  await setup(page)
  await page.route('https://slopless-test.invalid/rest/v1/slo_feedback**', (route) => {
    expect(route.request().postDataJSON()).toEqual({
      category: 'Feature request',
      message: 'Please add filters.',
    })
    return ++attempts === 1
      ? route.fulfill({ status: 503, json: { message: 'offline' } })
      : route.fulfill({ status: 201, body: '' })
  })
  await page.getByText('Continue with Google').click()
  await page.getByText('Skip to library').click()
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Your account').click()
  await button('Account settings').click()
  await button('Feedback').click()
  await page.getByLabel('Topic').selectOption('Feature request')
  await page.getByLabel('Message', { exact: true }).fill('Please add filters.')
  await button('Send feedback').click()
  await expect(page.getByText(/Feedback could not be sent/)).toBeVisible()
  await button('Send feedback').click()
  await expect(page.getByText('Thanks for the feedback!')).toBeVisible()
  expect(attempts).toBe(2)
})

test('account reset uses the existing recovery flow and deletion requires confirmation', async ({
  page,
}) => {
  const calls = await setup(page)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await button('Sign in').click()
  await page.getByText('Skip to library').click()
  await button('Your account').click()
  await button('Account settings').click()
  await button('Account').click()
  await button('Email password reset link').click()
  await expect(page.getByText(/Check your email and open/)).toBeVisible()
  expect(calls).toContain('recover')
  await button('Delete account').click()
  await expect(button('Permanently delete account')).toBeDisabled()
  await page.getByLabel('Type DELETE to confirm').fill('DELETE')
  await expect(button('Permanently delete account')).toBeEnabled()
  await button('Keep account').click()
  await expect(button('Permanently delete account')).toHaveCount(0)
})

test('a failed profile save keeps edits for retry and a successful retry preserves unsent feedback', async ({
  page,
}) => {
  await setup(page)
  await page.getByText('Continue with Google').click()
  await page.getByText('Skip to library').click()
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Your account').click()
  await button('Account settings').click()
  await expect(button('Save profile')).toBeDisabled()
  await button('Feedback').click()
  await page.getByLabel('Message', { exact: true }).fill('Work in progress')
  await button('Profile').click()
  await page.getByLabel('Display name').fill('New display name')
  await page.route(
    'https://slopless-test.invalid/rest/v1/slo_profiles**',
    (route) => route.fulfill({ status: 403, json: { message: 'Denied' } }),
    { times: 1 },
  )
  await button('Save profile').click()
  await expect(page.locator('dialog [role=alert]')).toContainText('Could not save')
  await expect(page.getByLabel('Display name')).toHaveValue('New display name')
  await button('Save profile').click()
  await expect(page.getByText('Profile saved')).toBeVisible()
  await button('Feedback').click()
  await expect(page.getByLabel('Message', { exact: true })).toHaveValue('Work in progress')
})

test('Get started offers account photos on hosted libraries and credits a saved avatar', async ({
  page,
}) => {
  await setup(page)
  await page.getByText('Continue with Google').click()
  await page.getByText('Skip to library').click()
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Get started').click()
  await button('Add photo').click()
  await page.getByLabel('Profile photo').setInputFiles('public/examples/forma.jpg')
  await button('Save profile').click()
  await expect(button('Edit photo')).toBeVisible()
  await expect(page.locator('.setup')).toContainText('0 of 3')
  await button('Add image').click()
  await expect(page.getByRole('dialog', { name: 'New project' })).toBeVisible()
})

for (const link of [false, true]) {
  test(
    link
      ? 'Guest link enters once and cleans the URL'
      : 'Guest code rejects invalid input and accepts a retry',
    async ({ page }) => {
      await setup(page)
      const code = 'ABCD-1234-ABCD-1234'
      let attempts = 0
      await page.route('**/auth/v1/signup**', (r) =>
        r.fulfill({ json: { ...session, user: { ...user, email: '', is_anonymous: true } } }),
      )
      await page.route('**/rest/v1/rpc/slo_redeem', (r) => {
        attempts++
        return r.fulfill({ json: r.request().postDataJSON().invitation === 'ABCD1234ABCD1234' })
      })
      await page.route('**/rest/v1/rpc/slo_guest_active', (r) => r.fulfill({ json: true }))
      await page.goto(link ? '/?visit=1#guest=' + code : '/')
      if (!link) {
        await page.getByRole('button', { name: 'Continue as guest' }).click()
        await page.getByLabel('Guest code', { exact: true }).fill('0000000000000000')
        await page.getByRole('button', { name: 'Open guest library' }).click()
        await expect(page.locator('form [role=alert]')).toContainText('invalid')
        await page.getByLabel('Guest code', { exact: true }).fill(code.toLowerCase())
        await page.getByRole('button', { name: 'Open guest library' }).click()
      }
      await expect(page.getByText('Skip to library')).toBeVisible()
      expect(new URL(page.url()).hash).toBe('')
      await page.reload()
      await expect(page.getByText('Skip to library')).toBeVisible()
      expect(attempts).toBe(link ? 1 : 2)
    },
  )
}

test('Invitation manager creates, copies and revokes one invitation', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await setup(page)
  await page.route('**/auth/v1/token**', (r) =>
    r.fulfill({ json: { ...session, user: { ...user, app_metadata: { guest_admin: true } } } }),
  )
  const item = {
    id: 'test',
    capacity: 1,
    uses: 0,
    expires: new Date(Date.now() + 86400000).toISOString(),
    code: 'AABBCCDDEEFF0000',
  }
  let active = false
  await page.route('**/rest/v1/slo_invites**', (r) => {
    const req = r.request()
    if (req.method() === 'POST') {
      expect(req.postDataJSON()).toEqual({ capacity: 1 })
      active = true
      return r.fulfill({ status: 201, body: '' })
    }
    if (req.method() === 'PATCH') {
      expect(req.postDataJSON()).toEqual({ revoked: true })
      active = false
      return r.fulfill({ json: { id: item.id } })
    }
    return r.fulfill({ json: active ? [item] : [] })
  })
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await click('Sign in')
  await page.getByText('Skip to library').click()
  await click('Your account')
  await click('Account settings')
  await click('Account')
  await click('Invite one guest')
  const value = page.locator('.key-chars')
  await expect(value).not.toContainText('AABB-CCDD-EEFF-0000')
  await click('Reveal code')
  await expect(value).toHaveText('AABB-CCDD-EEFF-0000')
  await click('Hide code')
  await expect(value).toContainText('•')
  await click('Copy code')
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe('AABB-CCDD-EEFF-0000')
  await click('Copy link')
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe(new URL(page.url()).origin + '/?visit=1#guest=AABB-CCDD-EEFF-0000')
  page.once('dialog', (d) => d.accept())
  await click('Revoke invitation')
  await expect(page.getByText('Access revoked.')).toBeVisible()
})

test('Claude Desktop setup copies the hosted URL and offers a chat test without CLI steps', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await setup(page)
  await page.getByText('Continue with Google').click()
  await page.getByText('Skip to library').click()
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Get started').click()
  await button('Claude Desktop').click()
  await expect(button('Copy command')).toHaveCount(0)
  await button('Copy Slopless URL').click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'https://slopless.humanbuiltai.work/mcp',
  )
  await button('Copy test prompt').click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    'Use Slopless to call get_design_brief',
  )
  await button('Claude Code').click()
  await expect(button('Copy command')).toBeVisible()
  await button('Manage access').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Claude Code', exact: true }).click()
  await page.getByText('Using Claude Desktop?').click()
  await expect(
    page.getByRole('dialog').getByRole('link', { name: /Claude Connectors/ }),
  ).toHaveAttribute('href', 'https://claude.ai/customize/connectors')
})

async function connectPanel(page: Page) {
  await page.getByRole('button', { name: 'AI tools' }).click()
  await page.getByRole('button', { name: 'Manage connections' }).click()
}

test('AI tools shows the last brief and starts the next one in the connected app', async ({
  page,
}, info) => {
  await setup(page)
  await page.unroute('**/api/library')
  await page.route('**/api/library', (route) =>
    route.fulfill({
      json: {
        projects: ['Studio site', 'Field journal'],
        references: [],
        settings: { ...initialSettings(), revision: 1 },
      },
    }),
  )
  const grant = (id: string, name: string) => ({
    client: { id, name },
    scopes: [],
    granted_at: '2026-12-20T10:00:00Z',
  })
  let grants: ReturnType<typeof grant>[] = []
  let uses: object[] = []
  let failing = true
  await page.route('**/user/oauth/grants**', (route) =>
    failing ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ json: grants }),
  )
  await page.route('**/rest/v1/slo_agent_use**', (route) => route.fulfill({ json: uses }))
  await page.getByText('Continue with Google').click()
  const row = page.getByRole('button', { name: 'AI tools' })
  const card = page.getByRole('group', { name: 'AI tools' })
  const dot = page.locator('.agent-dot')
  const back = () => page.evaluate(() => window.dispatchEvent(new Event('focus')))

  await row.click()
  await expect(card).toContainText('Couldn’t check your tools.')
  failing = false
  await card.getByRole('button', { name: 'Try again' }).click()
  await expect(card).toContainText('Connect Claude, Codex or Antigravity')
  await expect(dot).toHaveCount(0)
  await expect(card.getByRole('button')).toHaveText(['Connect a tool'])

  // Before the migration, rows have no brief columns.
  grants = [grant('codex-1', 'Codex'), grant('claude-1', 'Claude')]
  uses = [{ client_id: 'claude-1', last_used: '2026-12-24T10:00:00Z' }]
  await back()
  await expect(card.locator('h4')).toHaveText('Claude')
  await expect(card).toContainText('No brief recorded yet.')
  await expect(card).toContainText('Also connected: Codex')
  await expect(dot).toHaveAttribute('data-brief', 'false')
  await page.screenshot({ path: info.outputPath('no-brief.png') })

  uses = [
    { client_id: 'claude-1', last_used: '2026-12-28T10:00:00Z', last_brief: null },
    {
      client_id: 'codex-1',
      last_used: '2026-12-27T10:00:00Z',
      last_brief: '2026-12-27T10:00:00Z',
      brief_project: 'Studio site',
    },
  ]
  await back()
  await expect(card.locator('h4')).toHaveText('Codex')
  await expect(card).toContainText('Last brief: Studio site')
  await expect(card).toContainText('Also connected: Claude')
  await expect(dot).toHaveAttribute('data-brief', 'true')
  await page.screenshot({ path: info.outputPath('desktop.png') })
  await page.keyboard.press('Escape')
  await expect(card).toBeHidden()

  await row.click()
  await card.getByRole('button', { name: 'Use it in a project' }).click()
  await expect(card).toBeHidden()
  const dialog = page.getByRole('dialog', { name: 'Build a brief' })
  await dialog.getByLabel('Project').selectOption('Studio site')
  await dialog.getByLabel('What are you designing?').fill('A poster & a flyer, 50% off')
  await dialog.getByRole('button', { name: 'Generate brief' }).click()
  const links = dialog.getByRole('link', { name: /^Open in/ })
  await expect(links).toHaveText(['Open in Codex', 'Open in Claude'])
  const sent = async (name: string, start: string) => {
    const href = (await dialog.getByRole('link', { name }).getAttribute('href'))!
    expect(href.startsWith(start)).toBe(true)
    return decodeURIComponent(href.slice(start.length))
  }
  const prompt = await sent('Open in Codex', 'codex://threads/new?prompt=')
  expect(prompt).toContain('get_design_brief')
  expect(prompt).toContain('A poster & a flyer, 50% off')
  expect(prompt).toContain('Studio site')
  expect(await sent('Open in Claude', 'claude://claude.ai/new?q=')).toBe(prompt)
  await page.screenshot({ path: info.outputPath('open-in.png') })

  // A phone has no app to open these links in, and the card must fit beside its navigation.
  await page.setViewportSize({ width: 375, height: 812 })
  await dialog.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await row.click()
  await expect(card).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: info.outputPath('phone.png') })
  await page.keyboard.press('Escape')
  await expect(card).toBeHidden()
  await expect(page.getByRole('dialog', { name: 'Navigation' })).toBeVisible()
  await row.click()
  await card.getByRole('button', { name: 'Use it in a project' }).click()
  await dialog.getByLabel('What are you designing?').fill('A poster')
  await dialog.getByRole('button', { name: 'Generate brief' }).click()
  await expect(dialog.getByRole('button', { name: 'Copy for connected agent' })).toBeVisible()
  await expect(links).toHaveCount(0)
})

test('MCP agent setup and revocation', async ({ page, context }, info) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await setup(page)
  let connected = true
  await page.route('**/user/oauth/grants**', (route) => {
    if (route.request().method() === 'DELETE') {
      expect(route.request().url()).toContain('client_id=codex')
      connected = false
      return route.fulfill({ status: 204 })
    }
    return route.fulfill({ json: connected ? [{ client: { id: 'codex', name: 'Codex' } }] : [] })
  })
  await page.getByText('Continue with Google').click()
  await page.getByText('Skip to library').click()
  await connectPanel(page)
  const dialog = page.getByRole('dialog')
  const toggle = dialog.getByRole('switch', { name: 'Disconnect Codex' })
  await expect(toggle).toBeChecked()
  // The steps stay stacked for someone who already has an agent connected.
  const stack = dialog.getByRole('button', { name: '3 agents' })
  await expect(stack).toHaveAttribute('aria-expanded', 'false')
  await expect(dialog.getByRole('button', { name: 'Copy command' })).toHaveCount(0)
  await stack.click()
  await expect(dialog.getByText('codex mcp login slopless_cloud')).toBeVisible()
  // The note under the steps keeps its own line. It once shared a class with the chat helper, which
  // pinned it to the corner on top of the card.
  const note = dialog.getByText('Authorized agents can read')
  await expect(note).toHaveCSS('position', 'static')
  await page.screenshot({ path: info.outputPath('desktop.png') })
  await page.setViewportSize({ width: 375, height: 812 })
  for (const [name, command] of [
    ['Claude Code', 'claude mcp add --transport http'],
    ['Antigravity', 'https://slopless.humanbuiltai.work/mcp'],
  ]) {
    await dialog.getByRole('button', { name, exact: true }).click()
    // The page you leave stays on screen while it slides away, so look in the current one.
    await dialog
      .locator('.source-page:not([data-side])')
      .getByText(/^Copy (command|URL)$/)
      .click()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(command)
    expect(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBeTruthy()
  }
  await expect(dialog.getByRole('button', { name: 'Antigravity', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.screenshot({ path: info.outputPath('phone.png') })
  await dialog.getByRole('button', { name: 'Antigravity', exact: true }).press('ArrowRight')
  await expect(dialog.getByRole('button', { name: 'Codex', exact: true })).toBeFocused()
  await expect(dialog.getByText('codex mcp login slopless_cloud')).toBeVisible()
  await dialog.getByRole('button', { name: 'Previous' }).click()
  await expect(dialog.getByText('+ Custom')).toBeVisible()
  await dialog.getByRole('button', { name: 'Collapse agents' }).click()
  await expect(dialog.getByText('+ Custom')).toBeHidden()
  page.once('dialog', (d) => d.dismiss())
  await toggle.click()
  await expect(toggle).toBeChecked()
  page.once('dialog', (d) => d.accept())
  await toggle.click()
  await expect(dialog).toContainText('No agents connected')
  expect(connected).toBe(false)
})

test('repeat sign-ins share one row and older ones can be removed', async ({ page }, info) => {
  await setup(page)
  let grants = [
    { id: 'claude-1', name: 'Claude', at: '2026-12-20T10:00:00Z' },
    { id: 'codex-1', name: 'Codex', at: '2026-12-21T10:00:00Z' },
    { id: 'claude-3', name: 'Claude', at: '2026-12-23T10:00:00Z' },
    { id: 'claude-2', name: 'Claude', at: '2026-12-22T10:00:00Z' },
  ]
  await page.route('**/rest/v1/slo_agent_use**', (route) =>
    route.fulfill({ json: [{ client_id: 'claude-1', last_used: '2026-12-24T10:00:00Z' }] }),
  )
  await page.route('**/user/oauth/grants**', (route) => {
    if (route.request().method() === 'DELETE') {
      const id = new URL(route.request().url()).searchParams.get('client_id')
      grants = grants.filter((g) => g.id !== id)
      return route.fulfill({ status: 204 })
    }
    return route.fulfill({
      json: grants.map(({ id, name, at }) => ({
        client: { id, name },
        scopes: [],
        granted_at: at,
      })),
    })
  })
  await page.getByText('Continue with Google').click()
  await page.getByText('Skip to library').click()
  await connectPanel(page)
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('switch')).toHaveCount(2)
  await dialog.getByText('3 sign-ins').click()
  await expect(dialog.locator('.agent-list li')).toHaveCount(3)
  await expect(dialog.locator('.agent-list li').first()).toContainText('most recent')
  await page.screenshot({ path: info.outputPath('grouped.png') })
  await page.setViewportSize({ width: 375, height: 812 })
  expect(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBeTruthy()
  await page.screenshot({ path: info.outputPath('grouped-phone.png') })
  page.once('dialog', (d) => d.accept())
  await dialog.getByRole('button', { name: 'Keep only the most recent' }).click()
  await expect(dialog.getByText('3 sign-ins')).toBeHidden()
  await expect(dialog.getByRole('switch')).toHaveCount(2)
  // An older sign-in that is still in use outlasts a newer one that never was.
  expect(grants.map((g) => g.id)).toEqual(['claude-1', 'codex-1'])
})

for (const replace of [false, true])
  test(`reconnecting ${replace ? 'replaces' : 'keeps'} earlier sign-ins`, async ({
    page,
  }, info) => {
    await setup(page)
    const id = 'd476c699-792f-474a-998f-707f0130afc1'
    const steps: string[] = []
    await page.route('**/oauth/authorizations/' + id, (route) =>
      route.fulfill({
        json: {
          authorization_id: id,
          client: { id: 'claude-2', name: 'Claude' },
          user,
          scope: 'openid',
          redirect_uri: 'https://client.invalid/',
        },
      }),
    )
    await page.route('**/oauth/authorizations/' + id + '/consent', (route) => {
      steps.push('approve')
      return route.fulfill({ json: { redirect_url: 'https://client.invalid/?code=test' } })
    })
    await page.route('**/user/oauth/grants**', (route) => {
      if (route.request().method() === 'DELETE') {
        steps.push('revoke ' + new URL(route.request().url()).searchParams.get('client_id'))
        return route.fulfill({ status: 204 })
      }
      return route.fulfill({
        json: [
          { client: { id: 'claude-1', name: 'Claude' } },
          { client: { id: 'codex-1', name: 'Codex' } },
        ],
      })
    })
    await page.route('https://client.invalid/**', (route) => {
      steps.push('redirect')
      return route.fulfill({ contentType: 'text/html', body: 'Connected' })
    })
    await page.goto('/?authorization_id=' + id)
    await page.getByText('Continue with Google').click()
    const option = page.getByRole('checkbox', { name: /Replace my earlier Claude sign-in/ })
    await expect(option).not.toBeChecked()
    if (replace) await option.check()
    await page.screenshot({ path: info.outputPath('consent.png') })
    await page.getByRole('button', { name: 'Allow access' }).click()
    await expect(page.getByText('Connected', { exact: true })).toBeVisible()
    expect(steps).toEqual(
      replace ? ['approve', 'revoke claude-1', 'redirect'] : ['approve', 'redirect'],
    )
  })

test('a hosted video goes to private storage before its still is saved, and a failed save removes it', async ({
  page,
}) => {
  const steps: string[] = []
  let fail = true
  await setup(page)
  await page.unroute('**/api/library')
  await page.route('**/api/library', (route) => {
    const req = route.request()
    if (req.method() === 'GET')
      return route.fulfill({
        json: { projects: ['Characters'], references: [], settings: initialSettings() },
      })
    const body = req.postDataBuffer()!.toString('latin1')
    const field = (name: string) =>
      body.match(new RegExp(`name="${name}"\\r\\n\\r\\n(.*)\\r\\n`))?.[1]
    expect(body).toContain('filename="still.jpg"')
    expect(body).not.toContain('name="video"')
    expect(field('clip')).toBe('mp4')
    expect(field('file')).toBe('clip.mp4')
    steps.push('save ' + field('id'))
    if (fail) return route.fulfill({ status: 502, json: { error: 'Storage request failed.' } })
    return route.fulfill({
      json: {
        id: field('id'),
        project: 'Characters',
        title: 'clip',
        note: '',
        source: '',
        tags: [],
        description: '',
        starred: false,
        created: new Date().toISOString(),
        colors: ['#FFFFFF'],
        width: 320,
        height: 180,
        method: 'local',
        file: 'clip.mp4',
        clip: 'mp4',
      },
    })
  })
  await page.route('**/api/library?image=*', (route) =>
    route.fulfill({ path: 'public/examples/forma.jpg' }),
  )
  await page.route('https://slopless-test.invalid/storage/v1/object/**', (route) => {
    const req = route.request()
    expect(req.headers().authorization).toBe('Bearer access')
    if (req.method() === 'DELETE') {
      steps.push('remove ' + req.postDataJSON().prefixes[0])
      return route.fulfill({ json: [] })
    }
    steps.push('upload ' + new URL(req.url()).pathname.split('/slopless/')[1])
    return route.fulfill({ json: { Id: '1', Key: 'clip' } })
  })
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.getByText('Skip to library').click()
  await page.getByRole('button', { name: 'Add reference', exact: true }).first().click()
  await page.getByLabel('Choose screenshot').setInputFiles('tests/fixtures/clip.mp4')
  const save = page.getByRole('button', { name: 'Save reference' })
  await save.click()
  await expect(page.locator('dialog').getByRole('alert')).toContainText('Storage request failed.')
  const id = steps[1].split(' ')[1]
  expect(steps).toEqual([`upload user-1/${id}.mp4`, `save ${id}`, `remove user-1/${id}.mp4`])
  fail = false
  await save.click()
  await expect(page.getByRole('button', { name: 'Open clip', exact: true })).toBeVisible()
  expect(steps).toHaveLength(5)
})

test('a connection key is shown once, copied into a command and revoked', async ({
  page,
  context,
}, info) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await setup(page)
  await page.route('**/user/oauth/grants**', (route) => route.fulfill({ json: [] }))
  let ready = false
  let keys: { id: string; name: string; created: string }[] = []
  let digest = ''
  await page.route('**/rest/v1/slo_agent_keys**', (route) => {
    const req = route.request()
    if (!ready)
      return route.fulfill({ status: 404, json: { code: 'PGRST205', message: 'missing' } })
    if (req.method() === 'POST') {
      const body = req.postDataJSON()
      expect(Object.keys(body).sort()).toEqual(['digest', 'name'])
      digest = body.digest
      keys = [{ id: 'key-1', name: body.name, created: '2026-12-29T13:00:00Z' }]
      return route.fulfill({ status: 201 })
    }
    if (req.method() === 'DELETE') {
      expect(req.url()).toContain('id=eq.key-1')
      keys = []
      return route.fulfill({ status: 204 })
    }
    expect(req.url()).not.toContain('digest')
    return route.fulfill({ json: keys })
  })
  await page.getByText('Continue with Google').click()
  await page.getByText('Skip to library').click()
  await page.getByRole('button', { name: 'AI tools' }).click()
  await page.getByRole('button', { name: 'Connect a tool' }).click()
  const dialog = page.getByRole('dialog')
  // Without the migration there is nothing to offer.
  await expect(dialog.getByText('codex mcp login slopless_cloud')).toBeVisible()
  const offer = dialog.getByText('Does Codex keep disconnecting? Use a key')
  await expect(offer).toHaveCount(0)
  ready = true
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await offer.click()
  await dialog.getByRole('button', { name: 'Create a key for Codex' }).click()
  const command = dialog.getByText('codex mcp remove slopless_cloud')
  await expect(command).toBeVisible()
  await expect(command).not.toContainText(/slop_[\w-]{43}/)
  await dialog.getByRole('button', { name: 'Copy command with key' }).click()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  const key = copied.match(/Bearer (slop_[\w-]{43})"/)![1]
  const hash = (text: string) => createHash('sha256').update(text).digest('hex')
  expect(hash(key)).toBe(digest)
  expect(copied).toContain('url = "https://slopless.humanbuiltai.work/mcp"')
  const row = dialog.getByRole('switch', { name: /Revoke Codex key/ })
  await expect(row).toBeChecked()
  await expect(dialog).toContainText('Not used yet')
  await command.scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('desktop.png') })
  await page.setViewportSize({ width: 375, height: 812 })
  await command.scrollIntoViewIfNeeded()
  expect(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBeTruthy()
  await page.screenshot({ path: info.outputPath('phone.png') })
  await row.scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('phone-list.png') })

  // The Antigravity app takes a header, because it doesn't come with the agy command.
  await dialog.getByRole('button', { name: 'Antigravity', exact: true }).click()
  await dialog.getByText('Does Antigravity keep disconnecting? Use a key').click()
  await dialog.getByRole('button', { name: 'Create a key for Antigravity' }).click()
  const copyKey = dialog.getByRole('button', { name: 'Copy command with key' })
  await copyKey.click()
  const setting = await page.evaluate(() => navigator.clipboard.readText())
  expect(setting).toContain('.gemini/config')
  expect(hash(setting.match(/slop_[\w-]{43}/)![0])).toBe(digest)
  await copyKey.scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('antigravity-phone.png') })
  await page.setViewportSize({ width: 1280, height: 900 })
  await copyKey.scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('antigravity.png') })
  await dialog.getByText('Add it in the app instead').click()
  await dialog.getByRole('button', { name: 'Copy header value' }).click()
  const value = await page.evaluate(() => navigator.clipboard.readText())
  expect(value).toMatch(/^Bearer slop_[\w-]{43}$/)
  expect(hash(value.slice(7))).toBe(digest)
  await page.setViewportSize({ width: 375, height: 812 })
  expect(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBeTruthy()

  // Only the Codex key is left to revoke.
  keys = [{ id: 'key-1', name: 'Codex', created: '2026-12-29T13:00:00Z' }]
  await dialog.getByRole('button', { name: 'Close' }).click()
  await page.setViewportSize({ width: 1280, height: 720 })
  await connectPanel(page)
  await expect(row).toBeChecked()
  await page.screenshot({ path: info.outputPath('list.png') })
  await expect(dialog.getByText('codex mcp remove slopless_cloud')).toHaveCount(0)
  page.once('dialog', (d) => d.accept())
  await row.click()
  await expect(dialog).toContainText('No agents connected')
  expect(keys).toEqual([])
})

test('Get started gives the Antigravity app steps before its command', async ({ page }, info) => {
  await setup(page)
  await page.getByText('Continue with Google').click()
  await page.getByText('Skip to library').click()
  await page.getByRole('button', { name: 'Get started', exact: true }).click()
  await page.getByRole('button', { name: 'Google Antigravity', exact: true }).click()
  await expect(page.getByText('+ Custom')).toBeVisible()
  await expect(page.getByText('agy mcp add')).toBeHidden()
  await page.getByText('+ Custom').scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('guide.png') })
  await page.getByText('Using the Antigravity CLI?').click()
  await expect(page.getByText('agy mcp add')).toBeVisible()
})
