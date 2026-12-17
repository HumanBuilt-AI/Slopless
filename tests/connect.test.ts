import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { connect } from '../scripts/connect-codex.mjs'

const site = 'https://design.example'
const issuer = 'https://project.supabase.co/auth/v1'
const hosted = ['--hosted', site]
const provider = {
  issuer,
  authorization_endpoint: issuer + '/oauth/authorize',
  token_endpoint: issuer + '/oauth/token',
  registration_endpoint: issuer + '/oauth/register',
}
function workspace(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'slopless-connect-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return { root, config: join(root, '.codex/config.toml') }
}

test('hosted setup checks discovery and keeps existing Codex settings', async (t) => {
  const { root, config } = workspace(t)
  const urls: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    urls.push(url)
    assert.equal(options.redirect, 'error')
    return Response.json(
      url.startsWith(site)
        ? { resource: site + '/mcp', authorization_servers: [issuer] }
        : provider,
    )
  })
  const entry = await connect(root, ['--hosted', site + '/mcp', '--print'])
  assert.equal(entry, '[mcp_servers.slopless_cloud]\nurl = "https://design.example/mcp"\n')
  assert.equal(existsSync(config), false)
  await connect(root, [])
  const local = readFileSync(config, 'utf8')
  assert.match(local, /stdio\.ts/)
  assert.deepEqual(urls, [])
  await connect(root, hosted)
  assert.deepEqual(urls, [
    site + '/.well-known/oauth-protected-resource/mcp',
    'https://project.supabase.co/.well-known/oauth-authorization-server/auth/v1',
  ])
  await connect(root, hosted)
  await connect(root, [])
  assert.equal(readFileSync(config, 'utf8'), local + '\n' + entry)

  const custom = local + '\n[custom]\nkeep = true\n'
  writeFileSync(config, custom)
  await assert.rejects(connect(root, hosted), /unchanged/)
  assert.equal(readFileSync(config, 'utf8'), custom)
})

test('invalid endpoints and disabled OAuth never register a fallback server', async (t) => {
  const { root, config } = workspace(t)
  for (const args of [
    ['--hosted'],
    ['--hosted', 'http://design.example'],
    ['--hosted', 'https://user:pass@design.example'],
    ['--hosted', site + '/mcp?token=secret'],
    ['--hosted', site + '/other'],
  ])
    await assert.rejects(connect(root, args))
  let resource = site + '/other'
  let disabled = true
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (url.startsWith(site)) return Response.json({ resource, authorization_servers: [issuer] })
    return disabled
      ? Response.json({ error_code: 'feature_disabled' }, { status: 404 })
      : Response.json({ ...provider, registration_endpoint: undefined })
  })
  await assert.rejects(connect(root, hosted), /does not match/)
  resource = site + '/mcp'
  await assert.rejects(connect(root, hosted), /OAuth server is disabled/)
  disabled = false
  await assert.rejects(connect(root, hosted), /dynamic client registration/)
  assert.equal(existsSync(config), false)
})
