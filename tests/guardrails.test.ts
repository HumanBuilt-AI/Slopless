import assert from 'node:assert/strict'
import { test } from 'node:test'
import sharp from 'sharp'
import { captures, inspectRenders, intentional, type Measurements } from '../src/mcp/guardrails'
import { reviewDesign } from '../src/mcp/review'

const m: Measurements = {
  overflow: 0,
  equalGrids: 0,
  iconCards: 0,
  pillHero: false,
  pills: 0,
  gradients: 0,
  shadows: 0,
  glass: 0,
  flatHeadings: false,
  bodyAndDisplayInter: true,
  repeatingMotion: 0,
  copy: [],
}
const raw = (color: string) =>
  sharp({ create: { width: 320, height: 240, channels: 3, background: color } })
const image = async (left = '#ffffff', right = '#000000') =>
  (
    await raw(left)
      .composite([
        {
          input: await raw(right).resize(160, 240).png().toBuffer(),
          left: 160,
          top: 0,
        },
      ])
      .png()
      .toBuffer()
  ).toString('base64')

test('pixel checks detect blank captures, reject malformed inputs and keep bytes out of snapshots', async () => {
  const screenshot = (await raw('#ffffff').jpeg().toBuffer()).toString('base64')
  const c = { width: 390, screenshot }
  const audit = await inspectRenders({ captures: [c] })
  assert.deepEqual(audit?.state.open, [{ width: 390, rule: 'blank' }])
  assert.ok(!JSON.stringify(audit).includes(screenshot))
  const agent = reviewDesign({ task: 'Test', revision: 'one', evidence: [] }, audit!.state)
  assert.equal(agent.status, 'issues')
  assert.throws(() =>
    reviewDesign({ task: 'Test', revision: 'two', evidence: [], previous: agent.snapshot }),
  )
  assert.throws(() => intentional.parse([{ rule: 'blank', reason: 'approved' }]))
  for (const bad of [
    'garbage',
    'data:image/png;base64,' + screenshot,
    Buffer.from('<svg/>').toString('base64'),
  ])
    await assert.rejects(inspectRenders({ captures: [{ ...c, screenshot: bad }] }))
  assert.throws(() => captures.parse([{ ...c, screenshot: 'a'.repeat(131073) }]))
  assert.throws(() => captures.parse([{ ...c, url: 'https://example.com' }]))
  assert.throws(() => captures.parse([{ width: 390 }]), /one capture_code or one screenshot/)
  assert.throws(() => captures.parse([{ ...c, capture_code: 'code' }]))
  await assert.rejects(inspectRenders({ captures: [c, c] }))
})

test('isolated choices are allowed and a stricter review still respects explicit design intent', async () => {
  const c = {
    width: 1440,
    screenshot: await image(),
    measurements: { ...m, glass: 8, copy: ['Seamless delivery'] },
  }
  const clean = await inspectRenders({ captures: [c], strictness: 'strict' })
  assert.deepEqual(clean?.report.findings, [])
  const colors = { ...c, screenshot: await image('#1455ee', '#9420ea') }
  const balanced = await inspectRenders({ captures: [colors] })
  assert.equal(balanced?.report.findings[0].disposition, 'suggestion')
  const strict = await inspectRenders({ captures: [colors], strictness: 'strict' })
  assert.deepEqual(strict?.state.open, [{ width: c.width, rule: 'palette' }])
  const reason = 'Approved festival colors'
  const kept = await inspectRenders(
    { captures: [colors], intentional: [{ rule: 'palette', reason }] },
    strict!.state,
  )
  assert.equal(kept?.report.findings[0].reason, reason)
  assert.deepEqual(kept?.state.open, [])
  assert.deepEqual(kept?.report.removed, [])
  await assert.rejects(
    inspectRenders({ captures: [colors], strictness: 'balanced' }, strict!.state),
  )
  await assert.rejects(
    inspectRenders({ captures: [{ width: c.width, screenshot: c.screenshot }] }, strict!.state),
  )
  await assert.rejects(inspectRenders({}, strict!.state), /needs new ones at the same widths/)
})

test('a screen can have both protected styling and unresolved copy or motion problems', async () => {
  const audit = await inspectRenders({
    captures: [
      {
        width: 390,
        screenshot: await image(),
        measurements: {
          ...m,
          pills: 9,
          glass: 6,
          repeatingMotion: 4,
          copy: ['Your headline here', 'Game-changing seamless feedback'],
        },
      },
    ],
    strictness: 'strict',
    intentional: [{ rule: 'effects', reason: 'The style guide specifies frosted labels.' }],
  })
  assert.deepEqual(audit?.state.open.map((f) => f.rule).sort(), ['copy', 'motion', 'placeholder'])
  assert.equal(audit?.report.findings.find((f) => f.rule === 'effects')?.disposition, 'intentional')
  assert.ok(!JSON.stringify(audit).includes('feedback'))
})

test('equally bright color families stay distinct and comparison rechecks stay bound', async () => {
  const options = { captures: [{ width: 1440, screenshot: await image('#bc3650', '#b05060') }] }
  const ref = {
    id: 'original',
    brief_id: 'c'.repeat(64),
    bytes: Buffer.from(await image('#117733', '#337744'), 'base64'),
    layout: true,
    color: true,
  }
  const result = await inspectRenders(options, undefined, ref)
  const match = result?.report.screens[0].reference
  assert.equal(match?.palette_overlap_percent, 0)
  assert.deepEqual(match?.tone_delta_points, { light: 0, dark: 0 })
  assert.equal(match?.edge_delta_points?.length, 3)
  await assert.rejects(inspectRenders(options, result!.state))
  await assert.rejects(inspectRenders(options, result!.state, { ...ref, id: 'different' }))
  const layoutOnly = await inspectRenders(options, undefined, { ...ref, color: false })
  assert.ok(!('color' in layoutOnly!.report.screens[0].reference!))
})
