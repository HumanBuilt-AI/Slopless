import assert from 'node:assert/strict'
import { test } from 'node:test'
import { z } from 'zod'
import { makeBrief, printMedium, socialMedium } from '../src/lib/brief'
import { reviewDesign, reviewInput, reviewPlan } from '../src/mcp/review'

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
  assert.deepEqual(ids, ['hierarchy', 'distance', 'production', 'facts'])
  assert.deepEqual(
    makeBrief([], '', poster).checks.map((g) => g.id),
    ['distance', 'production', 'facts'],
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
