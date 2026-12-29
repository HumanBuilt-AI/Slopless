import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { antigravityKeyCommand } from '../src/app/mcp-setup'

test('the Antigravity key command keeps other servers and never damages the settings file', (t) => {
  const home = mkdtempSync(path.join(tmpdir(), 'slopless-antigravity-'))
  t.after(() => rmSync(home, { recursive: true }))
  const file = path.join(home, '.gemini/config/mcp_config.json')
  const url = 'https://example.invalid/mcp'
  const run = (key: string) =>
    execFileSync('sh', ['-c', antigravityKeyCommand(url, key)], {
      env: { ...process.env, HOME: home },
      stdio: 'pipe',
    }).toString()
  const entry = (key: string) => ({
    serverUrl: url,
    headers: { Authorization: 'Bearer ' + key },
  })
  const saved = () => JSON.parse(readFileSync(file, 'utf8'))

  assert.match(run('slop_one'), /Added slopless_cloud/)
  assert.deepEqual(saved(), { mcpServers: { slopless_cloud: entry('slop_one') } })

  const other = { command: 'café', args: ['a'] }
  writeFileSync(
    file,
    JSON.stringify({ theme: 'dark', mcpServers: { slopless: { serverUrl: url }, other } }),
  )
  run('slop_two')
  assert.deepEqual(saved(), {
    theme: 'dark',
    mcpServers: { other, slopless_cloud: entry('slop_two') },
  })

  writeFileSync(file, '{"mcpServers":{,}')
  assert.throws(() => run('slop_three'), /nothing was changed/)
  assert.equal(readFileSync(file, 'utf8'), '{"mcpServers":{,}')
})
