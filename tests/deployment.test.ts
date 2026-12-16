import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Problem } from '../src/lib/model'
import { hostedOrigin } from '../src/lib/server'

const preview = {
  VERCEL: '1',
  VERCEL_ENV: 'preview',
  VERCEL_URL: 'slopless-abcdef-team.vercel.app',
  VERCEL_BRANCH_URL: 'slopless-git-library-team.vercel.app',
}

test('PR previews accept only their own deployment and branch URLs', () => {
  for (const host of [preview.VERCEL_URL, preview.VERCEL_BRANCH_URL])
    assert.equal(hostedOrigin(host, preview), 'https://' + host)
  for (const host of ['localhost:3217', 'other.vercel.app', preview.VERCEL_URL + '.example', '']) {
    assert.throws(
      () => hostedOrigin(host, preview),
      (error: unknown) => error instanceof Problem && error.status === 403,
    )
  }
})

test('production stays pinned and missing or malformed configuration fails closed', () => {
  const prod = { ...preview, VERCEL_ENV: 'production' }
  assert.throws(() => hostedOrigin(preview.VERCEL_URL, prod), /incomplete/)
  assert.throws(
    () => hostedOrigin(preview.VERCEL_URL, { ...preview, VERCEL: undefined }),
    /incomplete/,
  )
  for (const url of [
    'http://slopless.example',
    'https://slopless.example/path',
    'https://bad@slopless.example',
    'https://',
  ]) {
    assert.throws(
      () => hostedOrigin('slopless.example', { ...preview, SLOPLESS_ORIGIN: url }),
      /incomplete/,
    )
  }
  for (const env of [prod, preview]) {
    const pinned = { ...env, SLOPLESS_ORIGIN: 'https://slopless.example/' }
    assert.equal(hostedOrigin('slopless.example', pinned), 'https://slopless.example')
    assert.throws(() => hostedOrigin(preview.VERCEL_URL, pinned), /configured Slopless domain/)
  }
})
