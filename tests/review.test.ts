import assert from 'node:assert/strict'
import { examples } from '../src/lib/examples'
import { test } from 'node:test'
import { z } from 'zod'
import {
  digitalMedium,
  likelyLogo,
  makeBrief,
  printMedium,
  printSize,
  socialMedium,
} from '../src/lib/brief'
import type { Reference } from '../src/lib/model'
import { instructionsFor, reviewDesign, reviewInput, reviewPlan } from '../src/mcp/review'

const task = 'Polish the mobile toolbar'
const revision = 'first'
const review = (args: unknown) => reviewDesign(z.object(reviewInput).parse(args))
const issue = {
  status: 'issue',
  id: 'phone',
  observation: 'Save clips at 360px',
  fix: 'Wrap the row',
}
const passes = reviewPlan(task).map(({ id }) => ({
  id,
  status: 'pass',
  observation: 'Inspected ' + id,
}))

test('review includes reduced motion on mixed tasks and avoids accidental substring matches', () => {
  const ids = (name: string) => reviewPlan(name).map((g) => g.id)
  assert.deepEqual(ids('stable platform history'), ['desktop', 'phone', 'keyboard', 'states'])
  assert.ok(ids(task).includes('actions'))
  assert.ok(ids('animated portfolio homepage with form and dashboard').includes('motion'))
})

test('absent, unavailable or invalid evidence cannot clear findings', () => {
  assert.equal(review({ task, revision, evidence: [] }).status, 'incomplete')
  const first = review({ task, revision, evidence: [issue], preserve: ['Frosted button'] })
  assert.equal(first.status, 'issues')
  assert.deepEqual(first.snapshot.preserve, ['Frosted button'])
  const recheck = { task, revision: 'second', previous: first.snapshot }
  const blocked = review({
    ...recheck,
    evidence: [{ id: 'phone', status: 'unavailable', observation: 'No device' }],
  })
  assert.equal(blocked.status, 'issues')
  assert.equal(blocked.snapshot.open[0].fix, issue.fix)
  assert.ok(blocked.missing.includes('desktop'))
  assert.equal(review({ ...recheck, evidence: [] }).snapshot.open.length, 1)
  for (const evidence of [
    [issue, issue],
    [{ ...issue, id: 'form' }],
    [{ ...issue, fix: '' }],
    [{ ...issue, observation: ' ' }],
  ]) {
    assert.throws(() => review({ ...recheck, evidence }))
  }
  assert.throws(() => review({ ...recheck, revision, evidence: passes }), /different revision/)
  assert.throws(() => review({ ...recheck, task: 'other task', evidence: passes }), /same task/)
  const fixed = review({ ...recheck, evidence: passes })
  assert.equal(fixed.status, 'checked')
  assert.deepEqual(fixed.snapshot.preserve, first.snapshot.preserve)
  assert.deepEqual(fixed.resolved, ['phone'])
  assert.deepEqual(fixed.snapshot.open, [])
  assert.equal(
    review({ ...recheck, evidence: passes.filter(({ id }) => id === 'phone') }).status,
    'incomplete',
  )
})

test('print pieces get print checks and screens keep theirs', () => {
  const poster = 'A street poster/sign that says "OPEN LATE - 3AM"'
  const ids = reviewPlan(poster).map((g) => g.id)
  assert.deepEqual(ids, ['hierarchy', 'distance', 'overlap', 'production', 'facts'])
  assert.deepEqual(
    makeBrief([], '', poster).checks.map((g) => g.id),
    ['message', 'distance', 'overlap', 'production', 'facts'],
  )
  for (const task of ['Poster for our app launch', 'Menu flyer', 'Shop sign', 'Printed menu'])
    assert.ok(printMedium(task), task)
  for (const task of [
    'Landing page for a poster shop',
    'Poster gallery',
    'Store sign-in page',
    'Shop sign up form',
    'Instagram poster',
    'Print button',
    'Animated poster',
  ])
    assert.equal(printMedium(task), null, task)
  const evidence = ids.map((id) => ({ id, status: 'pass', observation: 'Inspected ' + id }))
  assert.equal(review({ task: poster, revision, evidence }).status, 'checked')
  assert.throws(() =>
    review({ task: poster, revision, evidence: [{ ...evidence[0], id: 'keyboard' }] }),
  )
})

test('social images get social checks and interfaces around them do not', () => {
  const post =
    'An instagram post that offers "A free starter kit and 50% off subscriptions through January 2027"'
  const ids = reviewPlan(post).map((g) => g.id)
  assert.deepEqual(ids, ['hierarchy', 'feed', 'placement', 'facts'])
  const brief = makeBrief([], '', post)
  assert.deepEqual(
    brief.checks.map((g) => g.id),
    ['feed', 'placement', 'facts'],
  )
  assert.equal(brief.medium, 'Instagram post')
  assert.equal(makeBrief([], '', 'Facebook post for our website').medium, 'Facebook post')
  for (const task of [
    'Instagram poster',
    'Instagram story for our app launch',
    'Instagram carousel',
    'Instagram 4:5 post',
    'Square image for our Instagram',
    'LinkedIn banner',
    'YouTube thumbnail',
    'Social media graphics',
    'Poster for Instagram',
    'Open graph image for the homepage',
  ])
    assert.ok(socialMedium(task), task)
  for (const task of [
    'Poster for our Instagram post launch party',
    'Landing page with an Instagram post',
    'Instagram post scheduler',
    'Instagram posts on our homepage',
    'Section with our latest Instagram posts',
    'Instagram login button',
    'Social proof cards',
    'Instagram video',
    'Instagram reel',
    'Animated Instagram story',
    'Big image grid',
  ])
    assert.equal(socialMedium(task), null, task)
  const evidence = ids.map((id) => ({ id, status: 'pass', observation: 'Inspected ' + id }))
  assert.equal(review({ task: post, revision, evidence }).status, 'checked')
  assert.throws(() =>
    review({ task: post, revision, evidence: [{ ...evidence[0], id: 'keyboard' }] }),
  )
})

test('every brief limits added copy without banning brand voice', () => {
  for (const task of [
    'A street sign that says "OPEN UNTIL 3AM EVERY NIGHT!"',
    'Portfolio homepage',
  ]) {
    const { text } = makeBrief([], '', task)
    assert.match(text, /Never invent or change facts/)
    assert.match(text, /exact copy in quotes, use only that copy/)
    assert.match(text, /keep the copy as written and report the conflict/)
    assert.match(text, /any other business’s design, cut it/)
    assert.ok(text.indexOf('Copy rules') < text.indexOf('Direction — '))
  }
  const facts = reviewPlan('A street sign that says "OPEN LATE"').find((g) => g.id === 'facts')
  assert.match(facts!.advice, /conflicts between sources, including any with quoted copy/)
  assert.match(facts!.advice, /no other text was added/)
})

const poster =
  'Design a digital poster for print that says "Subscriptions up to 40% off through January 2027"'

test('digital artwork for print is print, and a digital poster is a still image', () => {
  assert.ok(reviewPlan(poster).some((g) => g.id === 'production'))
  for (const task of [
    poster,
    'Printable digital flyer',
    'Print-ready digital 18x24 poster',
    'Digital poster to be printed at A3',
  ]) {
    assert.ok(printMedium(task), task)
    assert.equal(digitalMedium(task), null, task)
  }
  for (const task of [
    'A digital poster',
    'Digital event poster for our app',
    'Digital signage for the lobby',
    'Digital poster, not for print',
    "A digital poster that won't be printed",
  ]) {
    assert.ok(digitalMedium(task), task)
    assert.deepEqual(
      reviewPlan(task).map((g) => g.id),
      ['hierarchy', 'overlap', 'export', 'facts'],
      task,
    )
  }
  assert.ok(socialMedium('Digital poster for Instagram'))
  for (const task of [
    'Digital poster gallery',
    'Digital signage dashboard',
    'Animated digital poster',
    'Digital agency website',
    'Landing page with a digital poster',
    'Digital dashboard for printed reports',
  ])
    assert.ok(
      reviewPlan(task).some((g) => g.id === 'keyboard'),
      task,
    )
})

test('exact copy, percentages and prices become required facts', () => {
  const facts = (task: string) => makeBrief([], '', task).required_facts
  assert.deepEqual(facts(poster), [
    'Subscriptions up to 40% off through January 2027',
    'up to 40% off',
    'January 2027',
  ])
  assert.deepEqual(facts('Flyer, 18" x 24", that says “Half price”. $5 or 20-30% off'), [
    'Half price',
    '$5',
    '20-30% off',
  ])
  assert.deepEqual(facts('Poster that does not say "cheap", with a 50% opacity photo'), [])
  assert.match(makeBrief([], '', poster).text, /Keep these exact — "Subscriptions up to 40% off/)
})

test('print briefs show how large a reference can print', () => {
  const photo = { width: 720, height: 724 }
  assert.match(printSize(photo, poster)!, /2\.4 × 2\.4 in at 300 ppi, or 4\.8 × 4\.8 in at 150 ppi/)
  assert.doesNotMatch(printSize(photo, poster)!, /whole sheet/)
  for (const size of ['18x24', '24 x 18 in', '18" x 24"', '45.72 x 60.96 cm'])
    assert.match(printSize(photo, size + ' poster')!, /about 30 ppi/, size)
  assert.doesNotMatch(printSize(photo, '1080x1350 poster')!, /whole sheet/)
  assert.doesNotMatch(printSize({ width: 1800, height: 2400 }, '8x10 poster')!, /whole sheet/)
  assert.match(
    printSize({ width: 5400, height: 7200 }, '18x24 poster')!,
    /^1800 × 2400 px.*about 100 ppi.*original upload was larger/,
  )
  assert.equal(printSize(photo, 'Portfolio homepage'), null)
})

test('finished images drop interface and motion advice', () => {
  const still = makeBrief([], '', poster).text
  assert.match(still, /Deliver only the piece, with no page, toolbar/)
  assert.doesNotMatch(still, /clear controls in every style/)
  const screen = makeBrief([], '', 'Portfolio homepage').text
  assert.doesNotMatch(screen, /Deliver only the piece/)
  assert.match(screen, /clear controls in every style/)
})

test('a brief points out the logo and asks agents to admit missing images', () => {
  const ref = (id: string, title: string, tags: string[] = []): Reference => ({
    id,
    title,
    tags,
    project: 'Half Acre Club',
    created: '2026-01-01',
    note: '',
    description: '',
    source: '',
    colors: [],
    width: 720,
    height: 724,
    starred: false,
    method: 'local',
  })
  const refs = [ref('a', 'Half_Acre_Club'), ref('b', 'photo-01-box-opened')]
  const { text } = makeBrief(refs, 'Half Acre Club', poster)
  assert.equal(text.match(/Possible logo/g)?.length, 1)
  assert.match(text, /Half_Acre_Club\nPossible logo/)
  assert.match(text, /If you cannot see one, name it and say so first/)
  assert.equal(text.match(/Print size — /g)?.length, 2)
  assert.equal(likelyLogo([ref('c', 'Box', ['Logo'])], '', poster), 'c')
  assert.equal(likelyLogo([ref('c', 'Logo A'), ref('d', 'Logo B')], '', poster), null)
  assert.equal(likelyLogo([ref('c', 'Catalogong')], '', poster), null)
  assert.equal(likelyLogo(refs, 'Half Acre Club', 'Design a new logo'), null)
})

test('a check that does not apply needs a reason and cannot hide a finding', () => {
  const evidence = passes.map((row) =>
    row.id === 'keyboard' ? { ...row, status: 'not_applicable' } : row,
  )
  const done = review({ task, revision, evidence })
  assert.equal(done.status, 'checked')
  assert.deepEqual(
    done.not_applicable.map((r) => r.id),
    ['keyboard'],
  )
  assert.ok(!done.passed.includes('keyboard'))
  const first = review({ task, revision, evidence: [issue] })
  const skipped = passes.map((row) =>
    row.id === 'phone' ? { ...row, status: 'not_applicable' } : row,
  )
  const again = review({ task, revision: 'second', previous: first.snapshot, evidence: skipped })
  assert.equal(again.status, 'issues')
  for (const [name, id] of [
    [task, 'desktop'],
    [poster, 'hierarchy'],
    [poster, 'facts'],
  ])
    assert.throws(
      () =>
        review({
          task: name,
          revision,
          evidence: [{ id, status: 'not_applicable', observation: 'Skipped' }],
        }),
      /always apply/,
    )
})

test('screens and still pieces both get the repair limit, summary and feedback request', () => {
  for (const name of [task, 'Design a poster for a jazz night', 'Instagram post for a bakery']) {
    const text = instructionsFor(name)
    assert.match(text, /smallest change.*compare that render with the original/)
    assert.match(text, /Stop after two rounds of fixes/)
    assert.match(
      text,
      /what changed, what you kept on purpose, what is unresolved and what you could not check/,
    )
    assert.match(text, /ask the user what they think.*not approval/)
  }
})

const coke = 'Create a digital print poster for Coca-Cola’s new product lineup'

test('a digital print poster is a print piece', () => {
  for (const task of [
    coke,
    'Digital print flyer',
    'Digitally printed postcard',
    'Digital A3 print poster',
    'Digital printing: 18x24 poster',
  ]) {
    assert.ok(printMedium(task), task)
    assert.equal(digitalMedium(task), null, task)
  }
  for (const task of [
    'Digital poster, not a print poster',
    'Digital poster for a digital print shop',
    'Landing page for digital print posters',
  ])
    assert.equal(printMedium(task), null, task)
})

test('print briefs set the paper size and bleed, or say to ask', () => {
  const open = makeBrief([], '', coke)
  for (const text of [open.text, open.portable.text])
    assert.match(text, /Print setup\n• Final size — Not given\. Ask the user.*\n• Bleed — /)
  assert.match(open.portable.warnings.join(' '), /No paper size in the task/)
  const setup = (task: string) => makeBrief([], '', task).text
  assert.match(setup(coke + ', 24 x 18 in'), /Final size — 24 × 18 in.*\n.*24\.25 × 18\.25 in/)
  assert.doesNotMatch(setup('18x24 poster'), /Keep these exact/)
  assert.match(setup('A3 landscape poster'), /Final size — A3, 420 × 297 mm.*\n.*426 × 303 mm/)
  assert.match(setup('Letter-size poster'), /US Letter, 8\.5 × 11 in.*\n.*8\.75 × 11\.25 in/)
  assert.match(setup('Billboard, 14 x 48 ft'), /Final size — 168 × 576 in/)
  for (const task of [
    'Poster for A1 Auto Repair',
    'Tabloid-style poster',
    'Poster that says "2x4 lumber sale"',
  ])
    assert.match(setup(task), /Final size — Not given/, task)
  assert.doesNotMatch(
    makeBrief([], '', coke + ' A3 poster').portable.warnings.join(' '),
    /No paper size/,
  )
  for (const task of ['Digital poster', 'Portfolio homepage'])
    assert.doesNotMatch(setup(task), /Print setup/, task)
})

test('a marked logo that is too small for the piece gets a warning', () => {
  const mark = (id: string, width: number, extra = {}) => ({
    ...examples().references[0],
    id,
    title: 'Coca-Cola logo',
    project: 'Coke',
    tags: [],
    note: '',
    purpose: undefined,
    example: undefined,
    width,
    height: Math.round(width / 3),
    logo: true,
    ...extra,
  })
  const small = makeBrief([mark('a', 190)], 'Coke', coke)
  assert.match(small.text, /Logo too small — This file is only 190 × 63 px\..*about 0\.6 in/)
  assert.match(small.portable.warnings.join(' '), /Coca-Cola logo is only 190 × 63 px/)
  assert.doesNotMatch(small.portable.warnings.join(' '), /larger logo image/)

  const spare = makeBrief([mark('a', 190), mark('b', 2400, { logo: false })], 'Coke', coke)
  assert.match(spare.portable.warnings.join(' '), /larger logo image that isn’t marked/)

  const fine = (width: number, task: string, extra = {}) => {
    const brief = makeBrief([mark('a', width, extra)], 'Coke', task)
    assert.ok(brief.matches.length, task)
    return !/too small for this piece/.test(brief.text + brief.portable.warnings.join(' '))
  }
  assert.ok(fine(2400, coke))
  assert.ok(!fine(500, coke))
  assert.ok(fine(600, '18x24 poster'))
  assert.ok(fine(300, 'Printed business cards, 3.5 x 2 in'))
  assert.ok(fine(2400, 'Billboard, 14 x 48 ft'))
  assert.ok(!fine(190, 'Instagram post'))
  assert.ok(fine(300, 'Instagram post'))
  assert.ok(!fine(300, 'Digital signage, 3840x2160 px'))
  assert.ok(fine(190, coke, { original: 'svg' }))
  const vector = makeBrief([mark('a', 190, { original: 'svg' })], 'Coke', coke)
  assert.match(vector.text, /Logo size — .*saved original is an SVG/)
})
