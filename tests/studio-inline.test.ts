import assert from 'node:assert/strict'
import test from 'node:test'
import { layout, lineAt } from '../src/lib/studio'
import { paint } from '../src/app/studio-render'

test('saved inline text follows edited copy and preserves named boards and independent colors', () => {
  const line = { ...lineAt(0, 1000, 1000), size: 100, x: 5, font: 'Bricolage Poster' }
  const saved = layout.parse({
    copy: ['40%', 'off'],
    boards: [
      {
        title: 'Offer',
        width: 1000,
        height: 1000,
        paper: '#ffffff',
        art: null,
        logo: '',
        mark: { x: 0, y: 0, size: 10 },
        lines: [line, { ...line, x: 0, color: '#ff0000', inlineGap: -0.062 }],
      },
    ],
  })
  const board = saved.boards[0]
  assert.equal(board.title, 'Offer')
  const ctx = {
    font: '',
    fillStyle: '',
    fillRect() {},
    fillText() {},
    measureText(t: string) {
      return {
        width: t.length * 20,
        actualBoundingBoxLeft: 0,
        actualBoundingBoxRight: t.length * 20,
        actualBoundingBoxAscent: 70,
        actualBoundingBoxDescent: 0,
      }
    },
  }
  const canvas = { getContext: () => ctx } as unknown as HTMLCanvasElement
  const render = (copy: string[]) => paint(canvas, board, copy, new Map()).boxes
  assert.equal(render(saved.copy)[1].x, 123.8)
  assert.equal(ctx.font, '100px "Bricolage Poster"')
  assert.equal(ctx.fillStyle, '#ff0000')
  assert.equal(render(['5%', 'off'])[1].x, 103.8)
  assert.equal(render(['', 'off'])[0].x, 50)
})
