import { type Axis, type Pair, type Side } from './gut-pairs'
import { layouts, tall } from './gut-layouts'

// Original sample layouts, drawn as SVG in the browser so Gut Check never runs out of designs.
const stacks: Record<string, string> = {
  Arial: 'Arial, Helvetica, sans-serif',
  Georgia: 'Georgia, serif',
  'Courier New': 'Courier New, monospace',
  'Arial Black': 'Arial Black, Arial, sans-serif',
  'Times New Roman': 'Times New Roman, serif',
}
// Typefaces that come with most computers, each no wider than its fallback so text always fits.
const sansFaces = [
  'Arial, Helvetica, sans-serif',
  'Avenir Next, Segoe UI, Arial, sans-serif',
  'Avenir Next Condensed, Arial Narrow, Arial, sans-serif',
  'Helvetica Neue, Arial, sans-serif',
  'Gill Sans, Gill Sans MT, Arial, sans-serif',
]
const serifFaces = [
  'Georgia, serif',
  'Didot, Bodoni MT, Georgia, serif',
  'Baskerville, Times New Roman, Georgia, serif',
  'Iowan Old Style, Palatino, Palatino Linotype, Georgia, serif',
]
const lightTints = [
  '#ffe3dc',
  '#dcebff',
  '#fff0b8',
  '#e2f3d8',
  '#ece2ff',
  '#ffdfee',
  '#d5f1ee',
  '#f6e4cc',
]
const darkTints = [
  '#0f2b24',
  '#1b1f4b',
  '#3a1022',
  '#2b1645',
  '#0d2b3e',
  '#3b1d0d',
  '#20250f',
  '#2c1111',
]
const quiet = [
  ['#575851', '#c2c2b8', '#7c807f'],
  ['#4b5563', '#c5ccd3', '#8a95a1'],
  ['#6b5a4e', '#d3c7bb', '#978678'],
  ['#4f5b50', '#c6cec2', '#849184'],
]
export const rep = (n: number, f: (i: number) => string) =>
  Array.from({ length: n }, (_, i) => f(i)).join('')
// Shared colors, type and shapes for one side of a pair. Only the tested trait differs by side.
export function makeKit(pair: Pair, side: Side) {
  const {
    family,
    axis,
    variant,
    palette,
    dark: darkBase,
    serif: serifBase,
    round: roundBase,
  } = pair
  const second = side === 1
  const choice = (key: Axis, d = false) => (axis === key ? second : d)
  const dark = choice('tone', darkBase)
  const palettes = [
    ['#fd492f', '#ffdc4c', '#7a39e7'],
    ['#2159dd', '#69ccfd', '#ff7b42'],
    ['#f35416', '#f4c9ee', '#4350e9'],
    ['#aef47f', '#a39df9', '#f9c385'],
    ['#226946', '#ffc455', '#e95e31'],
    ['#b33f1a', '#fdb13d', '#282c1a'],
    ['#ff6d9f', '#b99cec', '#f7f778'],
    ['#2253c6', '#ffbd44', '#fb8476'],
    ['#3564cd', '#fb974d', '#addaf5'],
    ['#edff49', '#ff5fc1', '#8357ed'],
    ['#953835', '#e79942', '#176b52'],
    ['#badd2d', '#e55b37', '#566bf0'],
    ['#e4002b', '#ffb3c7', '#1d4ed8'],
    ['#0f766e', '#fb7185', '#fde047'],
    ['#7c3aed', '#34d399', '#fbbf24'],
    ['#ea580c', '#7dd3fc', '#14532d'],
    ['#be185d', '#fcd34d', '#0e7490'],
    ['#1e3a8a', '#f9a8d4', '#f97316'],
    ['#65a30d', '#fef08a', '#c026d3'],
    ['#dc2626', '#a7f3d0', '#312e81'],
    ['#0891b2', '#fdba74', '#9f1239'],
    ['#4338ca', '#bef264', '#f43f5e'],
    ['#a16207', '#93c5fd', '#b91c1c'],
    ['#047857', '#f0abfc', '#eab308'],
  ]
  const vivid = choice('color', true),
    mix = palette * 5 + variant,
    // Two in three vivid designs sit on a colored background.
    tinted = vivid && mix % 3 !== 0
  const [a, b, c] = vivid ? palettes[palette] : quiet[palette % 4]
  const bg = dark
    ? tinted
      ? darkTints[mix % 8]
      : ['#172021', '#161629', '#18181d', '#101815', '#17151a'][variant]
    : tinted
      ? lightTints[mix % 8]
      : ['#f8f5ed', '#ffffff', '#fff9ef', '#f0ebe0', '#f2f3fa'][variant]
  const sans = sansFaces[mix % 5],
    serifFace = serifFaces[(palette + variant) % 4]
  const fg = dark ? '#fbfaf2' : '#171718',
    muted = dark ? '#bcbfc7' : '#595857',
    sub = dark ? '#303239' : '#ffffff',
    line = dark ? '#484951' : '#c6c8c6'
  const accent = dark ? b : a,
    round = choice('shape', roundBase),
    r = round ? 26 : 0
  const wide = !tall.includes(family),
    w = wide ? 1080 : 680,
    h = wide ? 760 : 932
  const serif = !choice('type', !serifBase),
    font = serif ? 'Georgia' : 'Arial'
  const loud = choice('typography'),
    busy = choice('density')
  let seq = 0
  const t = (
    x: number,
    y: number,
    s: number,
    text: string,
    col = fg,
    bold = 400,
    face = 'Arial',
    anchor = 'start',
    spacing = 0,
  ) =>
    '<text font-family="' +
    (loud
      ? stacks[['Courier New', 'Georgia', 'Arial Black', 'Times New Roman'][seq++ % 4]]
      : face === 'Arial'
        ? sans
        : serifFace) +
    '" x="' +
    x +
    '" y="' +
    y +
    '" font-size="' +
    s +
    '" fill="' +
    col +
    '" font-weight="' +
    (loud && seq % 3 === 0 ? 800 : bold) +
    '" text-anchor="' +
    anchor +
    '" letter-spacing="' +
    (loud ? 1 : spacing) +
    '">' +
    text +
    '</text>'
  const title = (x: number, y: number, s: number, text: string, col = fg, anchor = 'start') =>
    t(
      x,
      y,
      s * (choice('scale') ? 0.61 : 1),
      text,
      col,
      serif ? 400 : 700,
      font,
      anchor,
      -s * 0.045,
    )
  const small = (x: number, y: number, text: string, col = fg, anchor = 'start') =>
    t(x, y, 18, text, col, 600, 'Arial', anchor, 1)
  const rect = (
    x: number,
    y: number,
    w: number,
    h: number,
    col: string,
    rad = 0,
    stroke = 'none',
    extra = '',
  ) =>
    '<rect x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    w +
    '" height="' +
    h +
    '" rx="' +
    rad +
    '" fill="' +
    col +
    '" stroke="' +
    stroke +
    '" stroke-width="2" ' +
    extra +
    '/>'
  const dot = (x: number, y: number, r: number, col: string) =>
    '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + col + '"/>'
  const path = (d: string, fill: string, stroke = 'none', sz = 2) =>
    '<path d="' + d + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sz + '"/>'
  const rule = (x: number, y: number, x2: number, y2: number, col = line) =>
    path('M' + x + ' ' + y + 'L' + x2 + ' ' + y2, 'none', col)
  const group = (body: string, transform: string) =>
    '<g transform="' + transform + '">' + body + '</g>'
  const gradient = (id: string, from: string, to: string) =>
    '<linearGradient id="' +
    id +
    '" x2=".8" y2="1"><stop stop-color="' +
    from +
    '"/><stop offset="1" stop-color="' +
    to +
    '"/></linearGradient>'
  const ink = (col: string) => {
    if (!col.startsWith('#')) return fg
    return parseInt(col.slice(1, 3), 16) * 0.299 +
      parseInt(col.slice(3, 5), 16) * 0.587 +
      parseInt(col.slice(5, 7), 16) * 0.114 >
      151
      ? '#141516'
      : '#ffffff'
  }
  const btn = (x: number, y: number, width: number, txt: string, main = true) => {
    const fill = main || choice('priority') ? (vivid && palette % 2 ? accent : fg) : bg
    return (
      rect(x, y, width, 62, fill, round ? 31 : 0, main && fill !== fg ? 'none' : fg) +
      t(
        x + width / 2,
        y + 39,
        22,
        choice('labels') ? (main ? 'Go' : 'More') : txt,
        ink(fill),
        700,
        'Arial',
        'middle',
      )
    )
  }
  const buttons = (x: number, y: number, size: number, l1: string, l2: string) =>
    btn(x, y, size, l1) + btn(x + size + 16, y, size, l2, false)
  const nav = (name: string, side: string) =>
    t(42, 56, 30, name, fg, 800, 'Arial', 'start', -1) + small(w - 42, 53, side, fg, 'end')
  const star = (x: number, y: number, rays: number, rad: number, col: string) =>
    path(
      'M' +
        rep(rays * 2, (i) => {
          const angle = (i * Math.PI) / rays,
            rs = i % 2 ? rad * 0.48 : rad
          return x + Math.cos(angle) * rs + ' ' + (y + Math.sin(angle) * rs) + ' '
        }) +
        'Z',
      col,
    )

  const grain = variant * 7
  const defs =
    gradient(
      'wash',
      bg,
      dark
        ? ['#5b3a72', '#1f5a6b', '#7a3b2e', '#2f6148', '#7a2f58'][variant]
        : ['#d9a5ea', '#8fcbff', '#ffbd80', '#a9dc9f', '#ff94b8'][variant],
    ) +
    gradient('mix', a, b) +
    gradient('cool', b, c)
  const page = rect(0, 0, w, h, choice('backdrop') ? 'url(#wash)' : bg)
  return {
    ...{ family, axis, variant, palette, dark, serif, round, wide, busy, vivid },
    ...{ w, h, r, a, b, c, bg, fg, muted, sub, line, accent, font, grain, defs, page },
    ...{ t, title, small, rect, dot, path, rule, group, ink, btn, buttons, nav, star },
  }
}
export type Kit = ReturnType<typeof makeKit>

// The first twelve layouts.
function original(k: Kit) {
  const { family, axis, variant, round, busy, r, a, b, c, bg, fg, muted, sub, line, accent } = k
  const { grain, t, title, small, rect, dot, path, rule, group, ink, btn, buttons, nav, star } = k
  let out = ''
  switch (family) {
    case 0: {
      out +=
        nav('INDEX — Gallery', 'VISIT        PROGRAM        BAG (0)') + rule(42, 92, 1038, 92, fg)
      out +=
        rect(546, 126, 490, 585, a, r) +
        group(
          rep(10, (i) =>
            rect(
              -168,
              -168,
              336,
              336,
              i % 2 ? b : fg,
              round ? 65 : 0,
              'none',
              'transform="rotate(' + (i * 9 + grain) + ') scale(' + (1 - i * 0.075) + ')"',
            ),
          ),
          'translate(791 417)',
        ) +
        dot(791, 417, 30, c)
      out +=
        small(43, 168, 'EXHIBITION   /   0' + (variant + 1)) +
        title(36, 322, 118, ['Living', 'Other', 'Light', 'Open', 'Inner'][variant]) +
        title(36, 434, 118, ['Forms', 'Worlds', 'Play', 'Spaces', 'Orbit'][variant])
      out +=
        t(46, busy ? 492 : 541, 26, '08 June – 26 August') +
        t(46, busy ? 530 : 585, 26, 'West Hall, Level 2')
      if (busy)
        out +=
          small(46, 574, 'DAILY   10:00 – 18:00    /    FREE ENTRY') +
          rule(46, 592, 495, 592) +
          small(46, 622, 'TALKS    /    TOUR    /    FLOOR PLAN')
      out += btn(43, 648, 235, 'Plan your visit')
      break
    }
    case 1: {
      out += nav('away.', 'FLIGHTS   /   ONE WAY') + title(40, 172, 74, 'Your itinerary')
      out += rect(38, 217, 604, 439, sub, r, line) + rect(38, 217, 604, 145, a, r)
      out +=
        t(72, 308, 64, 'ORD', ink(a), 700) +
        t(605, 308, 64, ['SFO', 'NYC', 'PDX', 'MIA', 'SEA'][variant], ink(a), 700, 'Arial', 'end') +
        rule(246, 287, 430, 287, ink(a))
      out += path(
        'M329 284l-18 -26h8l27 24 20 1q14 5 0 9l-20 1 -27 24h-8l18 -26 -16 1 -8 7h-5l5 -12 -5 -12h5l8 8Z',
        ink(a),
      )
      out +=
        t(72, 431, 33, '8:45 am', fg, 700) +
        t(602, 431, 33, '11:20 am', fg, 700, 'Arial', 'end') +
        small(74, 474, 'CHICAGO', muted) +
        small(602, 474, 'NONSTOP', muted, 'end') +
        rule(70, 505, 610, 505)
      out +=
        small(73, 552, 'DATE', muted) +
        small(600, 552, 'SEAT', muted, 'end') +
        t(73, 602, 34, 'Sun, May 17') +
        t(600, 602, 34, '12C', fg, 700, 'Arial', 'end')
      out +=
        t(43, 733, 25, 'Economy  ·  1 adult') +
        t(636, 735, 42, '$268', fg, 700, 'Arial', 'end') +
        buttons(42, 818, 290, 'Book flight', 'Change dates')
      break
    }
    case 2: {
      out += nav('Side B®', 'NEW IN      VINYL      CART (0)') + title(35, 185, 94, 'New arrivals')
      const albums = ['Blue Hour', 'Paloma', 'Slow Burn', 'Transit', 'Field Trip']
      out += rep(busy ? 4 : 3, (i) => {
        const sz = busy ? 232 : 316,
          x = 42 + (busy ? 255 : 340) * i,
          y = busy ? 215 : 236,
          k = (i + variant) % 5
        let art = rect(0, 0, 316, 316, [a, b, c, fg, sub][k], r)
        if (k === 0) art += rep(18, (n) => dot(158, 158, 145 - n * 7, n % 2 ? fg : c))
        if (k === 1) art += star(158, 158, 17, 151, a) + dot(158, 158, 48, fg)
        if (k === 2) art += rep(5, (n) => rect(25 + n * 54, 30, 32, 256, n % 2 ? a : b, 16))
        if (k === 3) art += path('M20 296L158 24L296 296Z', b) + dot(158, 201, 57, a)
        if (k === 4)
          art += rep(4, (n) =>
            dot(90 + 136 * (n % 2), 90 + 136 * Math.floor(n / 2), 68, [b, c, a, fg][n]),
          )
        return (
          group(art, 'translate(' + x + ' ' + y + ') scale(' + sz / 316 + ')') +
          t(x, y + sz + 42, 27, albums[k], fg, 700) +
          t(x, y + sz + 76, 20, 'LP   /   $' + (28 + i * 2), muted)
        )
      })
      if (busy)
        out +=
          rule(42, 562, 1040, 562) +
          small(42, 606, 'STAFF PICKS · BACK IN STOCK · LIMITED PRESSINGS')
      out +=
        rule(42, 659, 1038, 659) +
        small(42, 708, 'WEEK 0' + (variant + 1)) +
        small(1035, 708, 'VIEW ALL  →', fg, 'end')
      break
    }
    case 3: {
      out +=
        nav('Northbank', 'ACCOUNTS    /    2026') +
        title(35, 173, 80, 'Spending') +
        t(
          1034,
          160,
          27,
          ['January', 'March', 'July', 'August', 'October'][variant],
          fg,
          500,
          'Arial',
          'end',
        )
      out +=
        rect(40, 209, 1000, 358, sub, r, line) +
        small(72, 262, 'THIS MONTH', muted) +
        t(70, 342, 72, '$3,248', fg, 700)
      out += rep(32, (i) => {
        let h = 30 + Math.abs(Math.sin(i * 2.8 + variant) * Math.cos(i * 0.5)) * 145
        return rect(73 + i * 29, 522 - h, 19, h, i % 5 ? accent : a, 9)
      })
      out +=
        buttons(40, 632, 227, 'See activity', 'Export CSV') +
        t(1030, 674, 25, '12% below last month', fg, 500, 'Arial', 'end')
      break
    }
    case 4: {
      out +=
        nav('FIELD NOTES', 'WALK   /   0' + (variant + 1)) +
        title(38, 179, 90, ['Pine Valley', 'Big Sur', 'Red Rock', 'Mt. Hood', 'Sky Ridge'][variant])
      out += rect(42, 219, 995, 378, 'url(#mix)', r) + dot(720 - variant * 43, 365, 94, '#ffedbd')
      out +=
        '<clipPath id="land">' +
        rect(42, 219, 995, 378, 'white', r) +
        '</clipPath><g clip-path="url(#land)">' +
        rep(6, (i) =>
          path(
            'M40 600 L40 ' +
              (326 + i * 44) +
              ' Q' +
              (230 + grain * 5) +
              ' ' +
              (517 + i * 28) +
              ' 620 ' +
              (323 + i * 53) +
              ' Q855 ' +
              (210 + i * 55) +
              ' 1040 ' +
              (380 + i * 29) +
              ' V610Z',
            ['#e7d5af', '#b7c792', '#62937e', '#336c67', '#214443', '#112b25'][i],
          ),
        ) +
        '</g>'
      out +=
        t(44, 674, 30, '8.5 km     /     2h 35m     /     Moderate', fg, 500) +
        btn(800, 633, 235, 'Open trail map')
      break
    }
    case 5: {
      out += nav('sundry', 'COFFEE CLUB') + title(38, 165, 74, 'Your delivery')
      out +=
        rect(42, 212, 596, 362, b, r) +
        group(
          rect(-118, -137, 236, 274, '#f5e6c0', 6) +
            rule(-118, -111, 118, -111, fg) +
            rule(-118, 113, 118, 113, fg) +
            star(0, 20, variant + 6, 79, a) +
            t(0, -66, 40, 'sundry', '#171718', 700, 'Georgia', 'middle', -2),
          'translate(340 392) rotate(-12)',
        )
      out +=
        t(42, 632, 32, 'House blend', fg, 700) +
        t(635, 632, 32, '$24', fg, 700, 'Arial', 'end') +
        t(42, busy ? 668 : 692, 23, 'Whole bean   ·   2 bags', muted)
      if (busy)
        out +=
          t(42, 708, 22, 'Roasted each Friday   /   Shipping included') +
          rule(42, 736, 638, 736) +
          rep(
            3,
            (i) =>
              rect(55, 240 + i * 94, 146, 77, sub, 8) +
              small(70, 269 + i * 94, ['ORIGIN', 'ROAST', 'WEIGHT'][i], muted) +
              t(70, 301 + i * 94, 20, ['Colombia', 'Medium', '340 g'][i]),
          )
      out +=
        t(42, 779, 24, 'Every four weeks') + buttons(42, 825, 290, 'Subscribe', 'Edit frequency')
      break
    }
    case 6: {
      out += nav('muse', 'NOW PLAYING') + rect(94, 113, 492, 492, a, r)
      out +=
        group(
          rep(
            24,
            (i) =>
              '<ellipse cx="0" cy="0" rx="' +
              (206 - i * 3) +
              '" ry="' +
              (70 + i * 4) +
              '" transform="rotate(' +
              (i * 7 + grain) +
              ')" stroke="' +
              (i % 2 ? c : '#fff') +
              '" stroke-width="5" fill="none"/>',
          ),
          'translate(340 359)',
        ) + dot(340, 359, 38, b)
      out +=
        title(
          44,
          690,
          54,
          ['Morning Light', 'Float', 'Oasis', 'Night Train', 'Nocturne'][variant],
        ) + t(44, 730, 24, 'The Violet Hours', muted)
      out +=
        rect(44, 770, 593, 6, line, 3) +
        rect(44, 770, 170 + variant * 42, 6, fg, 3) +
        dot(214 + variant * 42, 773, 10, fg)
      out += btn(43, 827, 288, 'Pause') + btn(348, 827, 288, 'Next track', false)
      break
    }
    case 7: {
      out += nav('Workshop', 'MY CLASSES     •     2026') + rect(42, 101, 375, 610, a, r)
      out += group(
        rep(10, (i) =>
          rect(
            -140,
            -180 + i * 38,
            280,
            30,
            i % 2 ? b : '#fff',
            14,
            'none',
            'transform="rotate(' + ((i - 5) * 5 + grain) + ')"',
          ),
        ),
        'translate(230 410)',
      )
      out +=
        small(474, 168, 'ONLINE COURSE') +
        title(
          470,
          260,
          64,
          ['Print design', 'Bookbinding', 'Letterpress', 'Typesetting', 'Screen print'][variant],
        )
      out += rep(3, (i) => {
        let y = 330 + i * (busy ? 61 : 80)
        return (
          rule(475, y, 1035, y) +
          t(475, y + 42, 25, ['Start', 'Duration', 'Price'][i], muted) +
          t(1035, y + 42, 25, ['May 20', '6 weeks', '$160'][i], fg, 600, 'Arial', 'end')
        )
      })
      if (busy)
        out += rule(475, 516, 1035, 516) + t(475, 556, 23, 'Materials provided   ·   12 places')
      out += buttons(474, 630, 270, 'Join class', 'View schedule')
      break
    }
    case 8: {
      out +=
        nav('Daylight', 'THURSDAY') +
        title(44, 158, 65, ['Santa Fe', 'Boulder', 'Lisbon', 'Austin', 'San Diego'][variant]) +
        t(38, 328, 172, 22 + variant + '°', fg, 400, 'Arial', 'start', -8)
      out +=
        dot(489, 250, 107, b) +
        rep(14, (i) =>
          group(rule(489, 110, 489, 131, b), 'rotate(' + i * (360 / 14) + ' 489 250)'),
        ) +
        rect(355, 319, 250, 55, sub, 28) +
        dot(435, 323, 57, sub) +
        dot(500, 329, 38, sub)
      out += t(43, 412, 27, 'Partly cloudy    H 28°    L 16°')
      out += rect(39, 461, 602, 299, sub, r) + small(62, 505, 'HOURLY', muted)
      const cols = busy ? 7 : 5
      out += rep(cols, (i) => {
        const x = 90 + (500 * i) / (cols - 1)
        return (
          t(x, 566, 22, i + 1 + ' pm', fg, 400, 'Arial', 'middle') +
          dot(x, 630, 24, i >= 4 ? a : b) +
          t(x, 718, 31, 27 - Math.abs(i - 2) + '°', fg, 600, 'Arial', 'middle')
        )
      })
      out += btn(43, 816, 594, 'View full forecast')
      break
    }
    case 9: {
      out += nav('ENCORE', 'TICKETS    /    ACCOUNT')
      let poster = rect(38, 92, 1004, 480, a, r)
      poster += rep(23, (i) =>
        group(
          rect(-9, -206, 18, 412, i % 2 ? '#16111d' : c, 6),
          'translate(798 330) rotate(' + (i * 7 + grain) + ')',
        ),
      )
      poster +=
        small(75, 154, 'LIVE AT THE FORUM', ink(a)) +
        title(62, 320, 115, ['Solar', 'Public', 'Stereo', 'After', 'Sound'][variant], ink(a)) +
        title(62, 441, 115, ['Flare', 'Works', 'Field', 'Dark', 'Wave'][variant], ink(a))
      poster += t(74, 529, 27, 'Saturday 15 August    /    Doors 7 pm', ink(a))
      out += busy
        ? group(poster, 'translate(14 30) scale(.665)') +
          rep(
            4,
            (i) =>
              rect(730, 92 + 86 * i, 313, 76, sub, r) +
              small(752, 126 + i * 86, ['SECTION A', 'ROW 07', '2 TICKETS', 'LIMIT 4'][i]) +
              t(
                752,
                153 + i * 86,
                18,
                ['Standing floor', 'Stage left', 'Early entry', 'Per customer'][i],
                muted,
              ),
          ) +
          rule(40, 448, 1038, 448) +
          rep(
            3,
            (i) =>
              rect(40 + i * 337, 469, 322, 108, sub, r) +
              small(56 + i * 337, 509, ['DOORS', 'OPENER', 'MAIN SET'][i], a) +
              t(56 + i * 337, 550, 26, ['7:00 PM', '8:00 PM', '9:15 PM'][i]),
          )
        : poster
      out +=
        buttons(41, 637, 235, 'Get tickets', 'See lineup') +
        t(1037, 680, 32, 'From $42', fg, 600, 'Arial', 'end')
      break
    }
    case 10: {
      out +=
        nav('Folio', 'MY LIBRARY     /     04') +
        title(40, 175, 92, 'Reading list') +
        rule(40, 211, 1040, 211, fg)
      const books = [
        'Other Skies',
        'After the Rain',
        'Soft Focus',
        'Pale Blue',
        'Space to Think',
        'The Field Guide',
        'Spring Tide',
      ]
      const actions = axis === 'labels' || axis === 'priority'
      out += rep(busy ? 5 : 3, (i) => {
        let step = busy ? 100 : actions ? 121 : 163,
          y = 229 + i * step
        return (
          rect(45, y, (step - 30) * 0.71, step - 30, [a, b, c, fg, sub][i], round ? 10 : 0) +
          dot(45 + (step - 30) * 0.355, y + (step - 30) * 0.46, 14, bg) +
          t(185, y + step * 0.45, 35, books[(i + variant) % 7], fg, 400, 'Georgia') +
          t(
            185,
            y + step * 0.45 + 29,
            18,
            ['Essays', 'Nature', 'Fiction', 'Art', 'Culture'][i],
            muted,
          ) +
          t(1034, y + step * 0.5, 26, 24 + i * 9 + '% read', fg, 400, 'Arial', 'end') +
          rule(41, y + step - 15, 1038, y + step - 15)
        )
      })
      if (actions) out += buttons(42, 628, 278, 'Continue reading', 'Add book')
      break
    }
    case 11: {
      out +=
        nav('Stride', 'TODAY') +
        title(
          41,
          162,
          65,
          ['Daily goals', 'Activity', 'Move rings', 'My targets', 'Training'][variant],
        )
      let rings = rep(3, (i) => {
        let rad = 202 - 44 * i
        return (
          '<g transform="rotate(-90 340 417)"><circle cx="340" cy="417" r="' +
          rad +
          '" fill="none" stroke="' +
          line +
          '" stroke-width="33"/><circle cx="340" cy="417" r="' +
          rad +
          '" fill="none" stroke="' +
          [a, b, c][i] +
          '" stroke-dasharray="' +
          rad * (5.2 - i * 0.95 - variant * 0.2) +
          ' 2000" stroke-linecap="' +
          (round ? 'round' : 'butt') +
          '" stroke-width="33"/></g>'
        )
      })
      rings +=
        t(340, 426, 60, 83 - variant * 3 + '%', fg, 700, 'Arial', 'middle') +
        small(340, 467, 'MOVE', muted, 'middle')
      out += busy
        ? group(rings, 'translate(-34 70) scale(.73)') +
          rep(
            4,
            (i) =>
              rect(388, 189 + 111 * i, 251, 100, sub, r) +
              small(408, 225 + 111 * i, ['STEPS', 'FLOORS', 'WALK', 'PULSE'][i], muted) +
              t(408, 265 + 111 * i, 29, ['8,720', '12', '6.1 km', '75 bpm'][i]),
          ) +
          rep(7, (i) =>
            rect(42 + i * 46, 594 - (i % 4) * 12, 35, 40 + (i % 4) * 12, i % 2 ? a : c, 4),
          )
        : rings
      out +=
        rect(42, 667, 597, 109, sub, r) +
        rep(
          3,
          (i) =>
            small(140 + i * 200, 706, ['MOVE', 'RUN', 'STAND'][i], muted, 'middle') +
            t(140 + i * 200, 751, 29, ['410 cal', '34 min', '7 hr'][i], fg, 600, 'Arial', 'middle'),
        )

      out += btn(42, 819, 594, 'Start workout')
      break
    }
  }
  return out
}

// Draws one side of a matched pair. Everything except the tested trait is shared.
export function drawDesign(pair: Pair, side: Side) {
  const k = makeKit(pair, side)
  const layout = layouts[pair.family - 12]
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    k.w +
    '" height="' +
    k.h +
    '"><defs>' +
    k.defs +
    '</defs>' +
    k.page +
    (layout ? layout.draw(k) : original(k)) +
    '</svg>'
  )
}

export const designImage = (pair: Pair, side: Side) =>
  'data:image/svg+xml,' + encodeURIComponent(drawDesign(pair, side))
