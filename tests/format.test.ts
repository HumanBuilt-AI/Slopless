import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makeBrief } from '../src/lib/brief'
import { pieceFormat, type Format } from '../src/lib/format'

const expected: Partial<Record<Format, string[]>> = {
  code: [
    'Portfolio homepage',
    'Landing page for a poster shop',
    'Landing page with an image of our chef',
    'Poster gallery',
    'Store sign-in page',
    'Shop sign up form',
    'Website for a hand-painted sign company',
    'Mobile menu',
    'Email to customers',
  ],
  vector: ['Logo for a pizza shop', 'A set of icons for our app'],
  document: ['Business card', 'Dinner menu for a bistro', 'Tri-fold brochure'],
  image: [
    'A street sign that says "OPEN UNTIL 3AM EVERY NIGHT!"',
    'A hand-painted shop sign',
    'A poster/sign that says “OPEN LATE”',
    'An illustration of a tired chef',
    'A sign that says "ORDER ON OUR WEBSITE"',
  ],
  layered: [
    'Poster for our app launch',
    'App launch poster',
    'Festival poster with the full line-up and schedule',
    'Poster that says "Friday 7pm Moon Choir, 8pm The Lamps, 9pm Night Bus, 10pm Low Tide, doors at six"',
    'Instagram post for a bakery',
  ],
  named: [
    'Make one image, not a web page: a street sign',
    'A street sign in HTML',
    'Poster as a PNG',
    'A dashboard in React',
  ],
  open: [
    'A short video for our launch',
    'Branding for a coffee shop',
    'Add a photo to the settings page',
  ],
}

test('the task decides which format a brief suggests', () => {
  for (const [format, tasks] of Object.entries(expected))
    for (const task of tasks) assert.equal(pieceFormat(task), format, task)
})

test('every brief names a format, defers to the task and asks before swapping', () => {
  const sign = makeBrief([], '', 'A street sign that says "OPEN LATE"')
  assert.equal(sign.format, 'image')
  assert.match(sign.text, /Best format — One finished image\n.*Do not build a web page/)
  assert.ok(sign.text.indexOf('Best format') < sign.text.indexOf('Direction — '))
  const named = makeBrief([], '', 'A street sign in HTML').text
  assert.match(named, /Best format — What the task asks for/)
  assert.doesNotMatch(named, /Do not build a web page/)
  for (const { text } of [sign, makeBrief([], '', 'Portfolio homepage')]) {
    assert.match(text, /If the task, the Direction or an approved decision says how to make it/)
    assert.match(text, /If you cannot make this format, say so before you start/)
    assert.match(
      text,
      /use your own built-in image generator\. If you have none, offer Slopless[^.]*once the user agrees/,
    )
    assert.match(text, /another connected app to make images only when the user names it/)
    assert.doesNotMatch(text, /connected apps first/)
  }
})
