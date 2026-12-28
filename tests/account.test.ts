import { test } from 'node:test'
import assert from 'node:assert/strict'

test('deletion requires a recent first-party session, cleans only owned images and stops on failure', async (t) => {
  const site = 'https://example.invalid'
  const auth = 'https://auth.invalid'
  const user = { id: '10000000-0000-4000-8000-000000000001', email: 'alex@example.invalid' }
  process.env.SLOPLESS_ORIGIN = site
  process.env.NEXT_PUBLIC_SUPABASE_URL = auth
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test'
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_test'
  delete process.env.VERCEL_ENV
  process.env.SLOPLESS_ORIGINALS = '1'
  const { DELETE } = await import('../src/app/api/account/route')
  const calls: string[] = []
  let files = [{ name: 'test.jpg', id: '123' }]
  let fail = false
  const account = '/auth/v1/admin/users/' + user.id
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    const url = new URL(request.url)
    assert.equal(url.origin, auth)
    const path = url.pathname
    calls.push(request.method + ' ' + path)
    if (path === '/auth/v1/user' || path === account) return Response.json(user)
    if (path === '/rest/v1/slo_profiles') return Response.json([])
    if (path === '/auth/v1/logout') return new Response(null, { status: 204 })
    if (path === '/storage/v1/object/list/slopless-originals') return Response.json([])
    if (path === '/storage/v1/object/list/slopless') {
      assert.equal((await request.json()).prefix, user.id)
      return Response.json(files)
    }
    if (path === '/storage/v1/object/slopless' && request.method === 'DELETE') {
      assert.deepEqual((await request.json()).prefixes, [user.id + '/test.jpg'])
      if (fail) return Response.json({ error: 'storage unavailable' }, { status: 400 })
      const result = Response.json(files)
      files = []
      return result
    }
    throw Error('Unexpected test request')
  })
  async function remove(overrides = {}, confirm = 'DELETE', origin = site) {
    const claims = {
      sub: user.id,
      iss: auth + '/auth/v1',
      amr: [{ method: 'oauth', timestamp: Math.floor(Date.now() / 1000) }],
      ...overrides,
    }
    const token = 'test.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.sig'
    return (
      await DELETE(
        new Request(site + '/api/account', {
          method: 'DELETE',
          headers: {
            host: 'example.invalid',
            origin,
            'x-slopless': '1',
            authorization: 'Bearer ' + token,
          },
          body: JSON.stringify({ email: user.email, confirm }),
        }),
      )
    ).status
  }
  assert.equal(await remove({}, 'DELETE', 'https://other.invalid'), 403)
  assert.equal(await remove({ client_id: 'oauth-tool' }), 401)
  assert.equal(await remove({ amr: [{ method: 'password', timestamp: 100 }] }), 403)
  assert.equal(await remove({}, 'no'), 400)
  assert.ok(calls.slice().every((x) => x === 'GET /auth/v1/user'))
  fail = true
  assert.equal(await remove(), 502)
  assert.ok(!calls.includes('DELETE ' + account))
  calls.length = 0
  fail = false
  assert.equal(await remove(), 204)
  assert.deepEqual(calls, [
    'GET /auth/v1/user',
    'GET /rest/v1/slo_profiles',
    'GET ' + account,
    'POST /auth/v1/logout',
    'POST /storage/v1/object/list/slopless-originals',
    'POST /storage/v1/object/list/slopless',
    'DELETE /storage/v1/object/slopless',
    'POST /storage/v1/object/list/slopless',
    'GET ' + account,
    'DELETE ' + account,
  ])
})
