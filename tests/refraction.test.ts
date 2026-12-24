import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lensMap } from '../src/app/refraction'

test('the picker lens bends the rim inward and preserves the center at phone and desktop sizes', () => {
  for (const [width, height] of [
    [288, 58],
    [345, 59],
    [428, 60],
  ]) {
    const map = lensMap(width, height, 34)
    const mid = Math.floor(height / 2) * width
    const x = Math.floor(width / 2)
    assert.equal(map[mid + x], mid + x)
    assert.ok(map[mid] > mid + 5)
    assert.ok(map[mid + width - 1] < mid + width - 6)
    assert.ok(map[x] > x + 5 * width)
    assert.ok(map[map.length - width + x] < map.length - 6 * width + x)
    assert.ok(map.every((pixel) => pixel < map.length))
  }
})
