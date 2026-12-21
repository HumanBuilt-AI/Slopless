import test from 'node:test'
import assert from 'node:assert/strict'
import { track } from '../src/app/analytics'

test('actions wait for Umami, tolerate blocking and skip pages without analytics', () => {
  const events: unknown[] = []
  const script = new EventTarget()
  const browser = {}
  const page = { querySelector: (): EventTarget | null => script, readyState: 'loading' }
  const globals = globalThis as unknown as { window?: unknown; document?: unknown }
  globals.window = browser
  globals.document = page
  try {
    track('signup', 'email')
    Object.assign(browser, { umami: { track: (...args: unknown[]) => events.push(args) } })
    script.dispatchEvent(new Event('load'))
    script.dispatchEvent(new Event('load'))
    track('search', 'library')
    Object.assign(browser, {
      umami: {
        track: () => {
          throw Error('blocked')
        },
      },
    })
    assert.doesNotThrow(() => track('reference_saved'))
    page.querySelector = () => null
    Object.assign(browser, { umami: { track: () => events.push('unexpected') } })
    track('gut_check_completed')
    assert.deepEqual(events, [
      ['signup', { source: 'email' }],
      ['search', { source: 'library' }],
    ])
  } finally {
    delete globals.window
    delete globals.document
  }
})
