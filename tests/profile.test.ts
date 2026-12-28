import test from 'node:test'
import assert from 'node:assert/strict'
import { examples } from '../src/lib/examples'
import {
  currentSettings,
  initialSettings,
  learnedLength,
  learnedLimit,
  validateSettings,
} from '../src/lib/directions'
import { makeBrief } from '../src/lib/brief'
import { findings, spinUp } from '../src/lib/profile'
import type { Reference } from '../src/lib/model'

const [base] = examples().references
const make = (id: string, changes: Partial<Reference>): Reference => ({
  ...base,
  id,
  example: undefined,
  title: id,
  project: 'Pizza',
  note: '',
  tags: [],
  purpose: undefined,
  method: 'visual',
  colors: ['#101010', '#E0452B'],
  description: '',
  ...changes,
})
const sign = make('sign', {
  note: 'Keep the hand-painted\nwobble.',
  description:
    'Subject: A pizza window sign.\nComposition: One slice fills the frame.\nMaterials: Chipped enamel on tin.\nType: Heavy slanted serif capitals with uneven edges.\nColor: Tomato red against black.\nMood: Loud and late-night.\nWorth borrowing: The drip under the last letter.',
})
const menu = make('menu', {
  description: 'Type: Tall serif numerals.\nColor: Black with one red price.',
  purpose: {
    focus: ['Typography'],
    borrow: 'Prices as the headline',
    avoid: '',
    inspirationOnly: false,
  },
})
const plain = make('plain', {
  method: 'local',
  description:
    'Square composition with a midtone base and a colorful palette. 17% light areas and 12% dark areas.',
})
const refs = [sign, menu, plain]
const library = { projects: ['Pizza'], references: refs }

test('each line names the images it came from, and shared traits come first in their part', () => {
  const all = findings(refs)
  const find = (text: string) => all.find((f) => f.text === text)!
  assert.deepEqual(find('Keep the hand-painted wobble.'), {
    part: 'Notes',
    key: 'sign:note',
    text: 'Keep the hand-painted wobble.',
    from: ['sign'],
    shared: false,
  })
  assert.equal(find('Prices as the headline').part, 'Notes')
  assert.deepEqual(find('Serif headlines').from, ['sign', 'menu'])
  assert.deepEqual(find('Dark overall tones').from, ['sign', 'menu', 'plain'])
  assert.equal(all.filter((f) => f.part === 'Type')[0].text, 'Serif headlines')
  assert.equal(find('Chipped enamel on tin.').part, 'Imagery')
  assert.equal(find('The drip under the last letter.').part, 'Details')
  // The subject belongs to that one image, and measurements say nothing about taste.
  assert.ok(!all.some((f) => /pizza window|light areas/.test(f.text)))
  assert.equal(all.find((f) => f.key === 'plain:Color')!.text, 'A palette of #101010, #E0452B')
  assert.equal(new Set(all.map((f) => f.key)).size, all.length)
  assert.ok(findings([make('long', { note: 'word '.repeat(200) })])[0].text.length <= learnedLength)
})

test('only checked lines and their images reach the profile and the brief', () => {
  const all = findings(refs)
  const checked = all.filter((f) =>
    ['sign:Type', 'sign:Color', 'shared:serif headlines'].includes(f.key),
  )
  const direction = spinUp(refs, checked, 'Late slice')
  assert.deepEqual(direction.picks, [
    { id: 'sign', focus: ['Typography', 'Color'] },
    { id: 'menu', focus: ['Typography'] },
  ])
  const settings = initialSettings()
  settings.directions.push(direction)
  settings.assignments.push({ project: 'Pizza', directionId: direction.id })
  const saved = validateSettings(settings, library)
  assert.equal(saved.directions[1].learned!.length, 3)
  const brief = makeBrief(refs, 'Pizza', 'Design a menu', saved)
  assert.match(brief.text, /Type — "Serif headlines" \(seen in "sign", "menu"\)/)
  assert.match(brief.text, /Color — "Tomato red against black\." \(seen in "sign"\)/)
  assert.deepEqual(brief.portable.publication!.learned?.length, 3)
  const everything = spinUp(
    refs,
    Array.from({ length: 40 }, () => all[0]),
  )
  assert.equal(everything.learned!.length, learnedLimit)
})

test('a line outlives a deleted image, and evidence must exist when it is saved', () => {
  const settings = initialSettings()
  settings.directions.push(spinUp(refs, findings(refs).slice(0, 4), 'Late slice'))
  const rest = { ...library, references: [menu, plain] }
  assert.throws(() => validateSettings(settings, rest))
  const [, kept] = currentSettings(settings, rest).directions
  assert.equal(kept.learned!.length, 4)
  assert.ok(kept.learned!.every((l) => !l.from.includes('sign')))
  validateSettings(currentSettings(settings, rest), rest)
})
