import type { Kit } from './gut-art'
import type { Axis } from './gut-pairs'

// Each layout has its own composition, so no two tasks share a skeleton.
// `axes` adds traits a layout can show. `hides` lists the ones that don't work in it.
type Layout = { tall?: boolean; axes: Axis[]; hides?: Axis[]; draw: (k: Kit) => string }
const rep = (n: number, f: (i: number) => string) =>
  Array.from({ length: n }, (_, i) => f(i)).join('')
// Rounded panels and spacing need panels to change. Labels and priority need two buttons.
const all: Axis[] = ['shape', 'density', 'labels', 'priority']
const clip = (id: string, shape: string, body: string) =>
  '<clipPath id="' +
  id +
  '">' +
  shape +
  '</clipPath><g clip-path="url(#' +
  id +
  ')">' +
  body +
  '</g>'

export const layouts: Layout[] = [
  {
    // Dinner recipe: a plate running off the left edge.
    axes: all,
    draw: ({
      a,
      b,
      c,
      fg,
      muted,
      bg,
      line,
      busy,
      variant: v,
      dot,
      star,
      t,
      title,
      small,
      buttons,
      rule,
      rect,
      r,
    }) =>
      rect(0, 0, 440, 760, a) +
      dot(250, 380, 300, '#ffffff') +
      dot(250, 380, 236, '#ece7dc') +
      rep(9, (i) => {
        const angle = i * 0.7 + v
        return i % 3
          ? dot(250 + Math.cos(angle) * 130, 380 + Math.sin(angle) * 130, 46, i % 2 ? b : c)
          : star(250 + Math.cos(angle) * 130, 380 + Math.sin(angle) * 130, 7, 62, '#3f7d4a')
      }) +
      dot(250, 380, 62, b) +
      dot(250, 380, 30, c) +
      small(612, 92, 'SERVES 4   ·   35 MIN') +
      title(606, 186, 80, ['Citrus', 'Tomato', 'Beet', 'Squash', 'Lentil'][v]) +
      title(606, 268, 80, ['salad', 'tart', 'gnocchi', 'risotto', 'soup'][v]) +
      rep(busy ? 7 : 4, (i) => {
        const y = 340 + i * (busy ? 38 : 62)
        return (
          t(
            610,
            y,
            busy ? 21 : 25,
            ['Olive oil', 'Sea salt', 'Fennel', 'Shallots', 'Mint', 'Lemon', 'Pepper'][i],
          ) +
          t(
            1030,
            y,
            busy ? 21 : 25,
            ['2 tbsp', 'A pinch', '1 bulb', '3', 'A handful', '1', 'To taste'][i],
            muted,
            400,
            'Arial',
            'end',
          ) +
          rule(610, y + (busy ? 12 : 22), 1030, y + (busy ? 12 : 22), line)
        )
      }) +
      (busy
        ? rect(610, 592, 420, 34, bg, r / 3, line) +
          t(626, 615, 18, 'Vegetarian, no nuts, freezes well', muted)
        : '') +
      buttons(610, 652, 202, 'Start cooking', 'Save recipe'),
  },
  {
    // Magazine cover: masthead across the top, art to every edge.
    tall: true,
    axes: ['density'],
    draw: ({
      a,
      b,
      c,
      fg,
      bg,
      ink,
      busy,
      variant: v,
      grain,
      dot,
      path,
      t,
      title,
      small,
      group,
      rect,
    }) =>
      clip(
        'art',
        rect(0, 232, 680, 600, '#fff'),
        rect(0, 232, 680, 600, a) +
          group(
            rep(7, (i) =>
              rect(
                -60,
                -430 + i * 26,
                120,
                860,
                i % 2 ? b : c,
                60,
                'none',
                'transform="rotate(' + (i * 26 + grain) + ')"',
              ),
            ),
            'translate(' + (v % 2 ? 430 : 280) + ' 610) scale(.8)',
          ),
      ) +
      dot(v % 2 ? 430 : 280, 610, 104, bg) +
      path('M' + (v % 2 ? 430 : 280) + ' 540a70 70 0 0 1 0 140Z', fg) +
      title(30, 176, 178, ['Forma', 'Habit', 'North', 'Salt', 'Verso'][v]) +
      small(34, 212, 'ISSUE 0' + (v + 3)) +
      small(646, 212, '$14', fg, 'end') +
      t(
        34,
        892,
        32,
        ['The quiet issue', 'Rooms we love', 'After the city', 'Made by hand', 'New weather'][v],
        fg,
        700,
      ) +
      (busy
        ? rep(
            3,
            (i) =>
              rect(34, 268 + i * 88, 286, 74, bg) +
              t(
                50,
                300 + i * 88,
                21,
                ['Ten small homes', 'A walk in Kyoto', 'Chairs, ranked'][i],
                fg,
                700,
              ) +
              t(50, 326 + i * 88, 18, 'Page ' + (24 + i * 31), fg),
          )
        : '') +
      t(646, 892, 24, 'Winter', ink(bg), 400, 'Arial', 'end'),
  },
  {
    // Shared calendar: a full month grid.
    axes: ['shape', 'density'],
    draw: ({
      a,
      b,
      c,
      fg,
      muted,
      sub,
      line,
      ink,
      busy,
      variant: v,
      r,
      t,
      title,
      small,
      rect,
      rule,
    }) =>
      title(40, 112, 84, ['January', 'March', 'June', 'August', 'October'][v]) +
      small(1038, 100, 'WEEK      MONTH      YEAR', fg, 'end') +
      rect(40, 150, 1000, 570, sub, r, line) +
      rep(
        7,
        (i) =>
          small(56 + i * 143, 184, ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'][i], muted) +
          (i ? rule(40 + i * 142.8, 150, 40 + i * 142.8, 720) : ''),
      ) +
      rep(4, (i) => rule(40, 204 + i * 129, 1040, 204 + i * 129)) +
      rep(28, (i) =>
        t(56 + (i % 7) * 143, 236 + Math.floor(i / 7) * 129, 22, String(i + 1), fg, 600),
      ) +
      rep(busy ? 9 : 5, (i) => {
        const day = (i * (busy ? 3 : 5) + v * 2) % 28,
          long = i % 3 === 0 && day % 7 < 5 ? 2 : 1,
          fill = [a, b, c][i % 3]
        return (
          rect(
            48 + (day % 7) * 142.8,
            250 + Math.floor(day / 7) * 129,
            142.8 * long - 16,
            busy ? 32 : 56,
            fill,
            r / 2.6,
          ) +
          t(
            60 + (day % 7) * 142.8,
            (busy ? 272 : 285) + Math.floor(day / 7) * 129,
            18,
            ['Studio', 'Lunch', 'Review', 'Dentist', 'Swim'][i % 5],
            ink(fill),
            700,
          )
        )
      }),
  },
  {
    // Group chat: staggered bubbles.
    tall: true,
    axes: ['shape', 'density'],
    draw: ({
      a,
      b,
      c,
      fg,
      bg,
      muted,
      sub,
      line,
      ink,
      busy,
      variant: v,
      r,
      dot,
      t,
      title,
      small,
      rect,
      rule,
    }) =>
      title(40, 96, 58, ['Lake house', 'Book club', 'Band practice', 'Family', 'Sunday run'][v]) +
      small(42, 134, '6 PEOPLE', muted) +
      rep(3, (i) => dot(640 - i * 40, 80, 28, [c, b, a][i])) +
      rule(0, 164, 680, 164) +
      rep(busy ? 8 : 5, (i) => {
        const mine = i % 3 === 2,
          high = busy ? 62 : 92,
          y = 190 + i * (busy ? 78 : 122),
          wide = [390, 300, 350, 430, 260, 380, 330, 290][(i + v) % 8],
          x = mine ? 640 - wide : 100
        return (
          (mine ? '' : dot(62, y + high - 28, 24, [b, c][i % 2])) +
          rect(x, y, wide, high, mine ? a : sub, r ? 30 : 0, mine ? 'none' : line) +
          t(
            x + 24,
            y + high / 2 + 8,
            busy ? 20 : 25,
            [
              'I can bring the tent',
              'Who has the key?',
              'On my way',
              'Leaving around nine',
              'Perfect',
              'Rain until noon',
              'Save me a seat',
              'See you there',
            ][(i + v) % 8],
            mine ? ink(a) : fg,
          )
        )
      }) +
      rect(40, 840, 516, 64, sub, r ? 32 : 0, line) +
      t(66, 880, 22, 'Message', muted) +
      rect(576, 840, 64, 64, a, r ? 32 : 0) +
      t(608, 882, 30, '↑', ink(a), 700, 'Arial', 'middle'),
  },
  {
    // City map: streets to every edge with one floating card.
    axes: ['shape', 'labels', 'priority'],
    draw: ({
      a,
      b,
      c,
      fg,
      muted,
      sub,
      line,
      dark,
      round,
      variant: v,
      r,
      dot,
      path,
      t,
      title,
      small,
      rect,
      group,
      buttons,
    }) => {
      const block = dark ? '#ffffff14' : '#0000000f'
      const left = v % 2 ? 40 : 610
      return (
        group(
          rep(48, (i) =>
            rect(
              -700 + (i % 8) * 178,
              -560 + Math.floor(i / 8) * 188,
              156,
              166,
              i % 11 === v ? b : block,
              round ? 18 : 0,
            ),
          ),
          'translate(540 380) rotate(' + (v * 6 - 14) + ')',
        ) +
        path(
          'M-20 ' + (560 - v * 40) + 'C260 ' + (420 + v * 20) + ' 420 720 640 520S980 260 1120 330',
          'none',
          c,
          70,
        ) +
        path(
          'M' +
            (v % 2 ? 1000 : 90) +
            ' 640L' +
            (v % 2 ? 830 : 260) +
            ' 470L' +
            (v % 2 ? 900 : 190) +
            ' 320L' +
            (v % 2 ? 720 : 400) +
            ' 190',
          'none',
          a,
          12,
        ) +
        dot(v % 2 ? 1000 : 90, 640, 20, fg) +
        dot(v % 2 ? 720 : 400, 190, 42, a) +
        dot(v % 2 ? 720 : 400, 190, 15, '#ffffff') +
        rect(left, 330, 430, 390, sub, r, line) +
        small(left + 32, 382, '12 MIN WALK', muted) +
        title(
          left + 30,
          456,
          60,
          ['Old Market', 'City Baths', 'Bakery Row', 'River Pier', 'The Arcade'][v],
        ) +
        t(left + 32, 508, 24, 'Open until 9 pm', muted) +
        t(left + 32, 556, 24, 'Left on Mill Lane, then') +
        t(left + 32, 588, 24, 'cross the footbridge.') +
        buttons(left + 32, 626, 175, 'Start route', 'Save place')
      )
    },
  },
  {
    // Furniture shop: one chair, a huge price, lots of air.
    axes: all,
    draw: ({
      a,
      b,
      c,
      fg,
      muted,
      sub,
      line,
      busy,
      variant: v,
      r,
      dot,
      path,
      t,
      title,
      small,
      rect,
      rule,
      buttons,
      group,
    }) =>
      small(42, 62, 'HUS OG HEM') +
      small(1038, 62, 'CHAIRS     TABLES     LAMPS', fg, 'end') +
      dot(580, 392, 256, b) +
      group(
        rect(-120, -190, 240, 210, a, r ? 60 : 0) +
          rect(-140, 12, 280, 62, a, r ? 30 : 0) +
          rect(-140, 12, 280, 62, '#00000022', r ? 30 : 0) +
          path('M-118 74L-146 250M118 74L146 250M-70 74L-60 220M70 74L60 220', 'none', c, 14) +
          (v % 2 ? path('M-120 -20H-176V60M120 -20H176V60', 'none', c, 16) : ''),
        'translate(580 380) scale(.98)',
      ) +
      title(40, 196, 96, ['Lund', 'Arc', 'Moss', 'Pilot', 'Fold'][v]) +
      t(44, 240, 25, 'Lounge chair', muted) +
      title(1036, 700, 92, ['$480', '$620', '$390', '$710', '$545'][v], fg, 'end') +
      rep(3, (i) => dot(1016 - i * 60, 200, 21, [c, b, a][i])) +
      (busy
        ? rep(
            4,
            (i) =>
              rect(852, 250 + i * 86, 186, 74, sub, r / 2, line) +
              small(868, 280 + i * 86, ['WIDTH', 'HEIGHT', 'WEIGHT', 'IN STOCK'][i], muted) +
              t(868, 308 + i * 86, 22, ['74 cm', '81 cm', '9 kg', '6 left'][i]),
          ) +
          rule(42, 290, 250, 290) +
          rep(5, (i) =>
            t(
              44,
              330 + i * 36,
              21,
              ['Solid ash frame', 'Wool cover', 'Repairable', 'Ships flat', '10 year warranty'][i],
            ),
          )
        : '') +
      buttons(42, 642, 196, 'Add to cart', 'See fabrics'),
  },
  {
    // Restaurant menu: centered type, no pictures.
    tall: true,
    axes: ['density'],
    draw: ({ a, fg, muted, line, busy, variant: v, t, title, small, rule, star, rect }) =>
      rect(26, 26, 628, 880, 'none', 0, a) +
      star(340, 92, 8 + v, 34, a) +
      title(340, 222, 104, ['Osteria', 'Juniper', 'Maison', 'Copper', 'Saffron'][v], fg, 'middle') +
      small(340, 268, 'DINNER, TUESDAY TO SUNDAY', muted, 'middle') +
      rep(busy ? 8 : 4, (i) => {
        const y = 346 + i * (busy ? 66 : 128)
        return (
          (busy || !i ? '' : rule(300, y - 62, 380, y - 62, a)) +
          t(
            340,
            y,
            busy ? 26 : 34,
            [
              'Charred leeks',
              'Ricotta dumplings',
              'Whole sea bream',
              'Lemon tart',
              'Bitter leaves',
              'Braised beans',
              'Lamb shoulder',
              'Affogato',
            ][(i + v) % 8],
            fg,
            600,
            'Georgia',
            'middle',
          ) +
          t(
            340,
            y + (busy ? 26 : 36),
            busy ? 18 : 22,
            [
              'hazelnut, brown butter   12',
              'sage, young peas   18',
              'fennel, olives   29',
              'burnt cream   9',
              'pear, walnut   11',
              'tomato, thyme   15',
              'mint, yogurt   27',
              'espresso   8',
            ][(i + v) % 8],
            muted,
            400,
            'Arial',
            'middle',
          )
        )
      }) +
      rule(60, 848, 620, 848, line) +
      t(340, 882, 21, 'Call 555 0142 for a table', muted, 400, 'Arial', 'middle'),
  },
  {
    // Home for sale: a drawn street front and a facts column.
    axes: all,
    draw: ({
      a,
      b,
      c,
      fg,
      muted,
      sub,
      line,
      dark,
      round,
      busy,
      variant: v,
      r,
      rect,
      path,
      dot,
      t,
      title,
      small,
      rule,
      buttons,
    }) =>
      clip(
        'yard',
        rect(40, 40, 640, 680, '#fff', r),
        rect(40, 40, 640, 680, dark ? c : b) +
          dot(560 - v * 60, 170, 56, dark ? b : c) +
          rect(40, 600, 640, 120, '#3e6b4b') +
          rect(150, 330, 420, 290, a) +
          (v % 2 ? rect(130, 296, 460, 42, fg) : path('M120 336L360 170L600 336Z', fg)) +
          rep(3, (i) => rect(190 + i * 125, 380, 90, 90, '#fff3cf', round ? 45 : 0)) +
          rect(315, 500, 90, 120, fg, round ? 20 : 0) +
          dot(110, 540, 60, '#2f5a3e') +
          rect(103, 560, 14, 60, '#4d3a2b') +
          dot(628, 556, 44, '#2f5a3e'),
      ) +
      small(730, 74, 'NEW LISTING') +
      title(726, 156, 68, ['8 Elm Row', 'Quay 21', '4 Hill St', 'Mill End', '9 Park Ln'][v]) +
      t(730, 208, 34, ['$540,000', '$725,000', '$418,000', '$610,000', '$892,000'][v], fg, 600) +
      rep(busy ? 6 : 3, (i) => {
        const y = 278 + i * (busy ? 52 : 104)
        return (
          rule(730, y - 32, 1040, y - 32, line) +
          t(
            730,
            y + (busy ? 2 : 22),
            busy ? 20 : 24,
            ['Bedrooms', 'Bathrooms', 'Garden', 'Built', 'Parking', 'Heating'][i],
            muted,
          ) +
          t(
            1040,
            y + (busy ? 2 : 22),
            busy ? 22 : 32,
            ['3', '2', '240 m²', '1928', '1 car', 'Heat pump'][i],
            fg,
            700,
            'Arial',
            'end',
          )
        )
      }) +
      (busy
        ? rect(730, 574, 310, 58, sub, r / 2, line) + t(748, 611, 20, 'Open house, Sat 10 am')
        : '') +
      buttons(730, 656, 147, 'Book visit', 'Floor plan'),
  },
  {
    // Focus timer: concentric circles and one number.
    tall: true,
    axes: ['labels', 'priority'],
    draw: ({ a, b, c, fg, muted, ink, variant: v, dot, path, t, title, small, buttons }) => {
      const angle = (0.6 + v * 0.28) * Math.PI - Math.PI / 2,
        x = 340 + Math.cos(angle) * 262,
        y = 440 + Math.sin(angle) * 262
      return (
        small(340, 74, 'SESSION ' + (v + 1) + ' OF 6', muted, 'middle') +
        title(
          340,
          146,
          58,
          ['Deep work', 'Reading', 'Sketching', 'Writing', 'Practice'][v],
          fg,
          'middle',
        ) +
        dot(340, 440, 262, b) +
        path('M340 440L340 178A262 262 0 ' + (v > 1 ? 1 : 0) + ' 1 ' + x + ' ' + y + 'Z', c) +
        dot(340, 440, 188, a) +
        t(
          340,
          478,
          122,
          ['24:10', '18:45', '32:00', '09:30', '15:20'][v],
          ink(a),
          700,
          'Arial',
          'middle',
          -4,
        ) +
        t(340, 760, 25, 'Next, a five minute break', muted, 400, 'Arial', 'middle') +
        buttons(42, 822, 290, 'Pause timer', 'End session')
      )
    },
  },
  {
    // Project board: three uneven columns of cards.
    axes: ['shape', 'density'],
    draw: ({
      a,
      b,
      c,
      fg,
      muted,
      sub,
      line,
      ink,
      busy,
      variant: v,
      r,
      rect,
      t,
      title,
      small,
      dot,
    }) =>
      title(
        40,
        96,
        62,
        ['Spring launch', 'Site refresh', 'New packaging', 'Field study', 'Annual report'][v],
      ) +
      rep(4, (i) => dot(1020 - i * 38, 76, 26, [a, b, c, fg][i])) +
      rep(3, (col) => {
        const x = 40 + col * 340,
          fill = [a, b, c][(col + v) % 3],
          n = busy ? [5, 4, 5][col] : [3, 2, 3][(col + v) % 3]
        return (
          rect(x, 138, 320, 50, fill, r / 2) +
          t(x + 18, 171, 22, ['To do', 'In progress', 'Done'][col], ink(fill), 700) +
          t(x + 300, 171, 22, String(n), ink(fill), 700, 'Arial', 'end') +
          rep(n, (i) => {
            const high = busy ? 92 : 158,
              y = 204 + i * (high + 14)
            return (
              rect(x, y, 320, high, sub, r / 1.6, line) +
              t(
                x + 20,
                y + (busy ? 36 : 48),
                busy ? 20 : 25,
                [
                  'Pick photos',
                  'Write captions',
                  'Test on phones',
                  'Print proofs',
                  'Call the venue',
                  'Order samples',
                  'Check prices',
                ][(i * 2 + col + v) % 7],
                fg,
                700,
              ) +
              small(x + 20, y + high - 20, ['MON', 'WED', 'FRI', 'TUE'][(i + col) % 4], muted) +
              (busy ? '' : dot(x + 282, y + high - 32, 17, [c, a, b][(i + col) % 3]))
            )
          })
        )
      }),
  },
  {
    // Long read: an article column with a pull quote.
    axes: ['density'],
    hides: ['typography'],
    draw: ({ a, fg, muted, line, busy, variant: v, t, title, small, rule, rect }) => {
      const lines = [
        'The ferry leaves before the light does, and by the time',
        'the harbor shows itself the coffee has gone cold.',
        'Nobody minds. The talk is of nets, of a cousin in the',
        'north, of the price of diesel and the coming frost.',
        'Out past the breakwater the engine drops a note and',
        'the gulls, who know the schedule, settle on the rail.',
        'There is an hour here that belongs to no one at all.',
        'I have crossed forty times and never seen it twice.',
        'On the far side a bell rings for the school boat, and',
        'the whole crossing begins again in the other direction.',
      ]
      return (
        small(42, 58, 'THE CROSSING') +
        small(1038, 58, '9 MIN READ', fg, 'end') +
        rule(42, 82, 1038, 82, fg) +
        title(
          540,
          210,
          104,
          ['Early Water', 'Slow Season', 'The Last Ferry', 'Salt Hours', 'Cold Harbor'][v],
          fg,
          'middle',
        ) +
        t(540, 262, 25, 'Words by Ines Marlow', muted, 400, 'Arial', 'middle') +
        rect(42, 330, 8, busy ? 330 : 290, a) +
        rep(4, (i) =>
          t(
            76,
            376 + i * 52,
            38,
            ['“An hour that', 'belongs to', 'no one', 'at all.”'][i],
            fg,
            400,
            'Georgia',
          ),
        ) +
        rep(busy ? 10 : 6, (i) =>
          t(420, 356 + i * (busy ? 33 : 52), busy ? 22 : 25, lines[i], fg, 400, 'Georgia'),
        ) +
        rule(42, 696, 1038, 696, line) +
        t(42, 734, 21, 'Next: The lighthouse keeper’s radio', muted)
      )
    },
  },
  {
    // Photographer portfolio: an uneven mosaic.
    axes: ['shape'],
    draw: ({ a, b, c, fg, bg, ink, variant: v, r, rect, dot, path, t, title, small, star }) => {
      const tiles = [
        [40, 40, 420, 430, a],
        [476, 40, 270, 206, b],
        [762, 40, 278, 430, c],
        [476, 262, 270, 208, fg],
        [40, 486, 270, 234, c],
        [326, 486, 420, 234, bg],
        [762, 486, 278, 234, b],
      ] as const
      return (
        tiles
          .map(([x, y, w, h, col], i) =>
            clip(
              'tile' + i,
              rect(x, y, w, h, '#fff', r),
              rect(x, y, w, h, col) +
                [
                  dot(x + w * 0.6, y + h * 0.42, 130, b) + rect(x, y + h * 0.7, w, h, fg),
                  star(x + w / 2, y + h / 2, 9 + v, 84, c),
                  path(
                    'M' +
                      x +
                      ' ' +
                      (y + h) +
                      'L' +
                      (x + w * 0.45) +
                      ' ' +
                      (y + 90) +
                      'L' +
                      (x + w) +
                      ' ' +
                      (y + h) +
                      'Z',
                    a,
                  ),
                  rep(6, (n) => rect(x + 20 + n * 42, y + 30 + n * 12, 22, 150, n % 2 ? a : b, 11)),
                  rep(5, (n) => dot(x + w, y + h, 210 - n * 42, n % 2 ? c : a)),
                  '',
                  dot(x + 80, y + 90, 60, a) + dot(x + 176, y + 140, 76, fg),
                ][i],
            ),
          )
          .join('') +
        title(340, 590, 74, ['Ana Ruiz', 'Tom Vale', 'Mei Sato', 'Kofi Lund', 'Isa Berg'][v]) +
        t(344, 636, 24, 'Photographs, 2019 to 2026', ink(bg)) +
        small(344, 696, 'INDEX     ABOUT     CONTACT')
      )
    },
  },
  {
    // Pricing plans: three cards, the middle one raised.
    axes: all,
    draw: ({
      a,
      b,
      fg,
      muted,
      sub,
      line,
      ink,
      busy,
      variant: v,
      r,
      rect,
      t,
      title,
      small,
      btn,
      path,
    }) =>
      title(
        540,
        104,
        66,
        ['Pick a plan', 'Simple pricing', 'Join the studio', 'Choose a size', 'Membership'][v],
        fg,
        'middle',
      ) +
      rep(3, (i) => {
        const mid = i === 1,
          x = 40 + i * 340,
          y = mid ? 146 : 184,
          high = mid ? 584 : 510,
          fill = mid ? a : sub,
          col = mid ? ink(a) : fg
        return (
          rect(x, y, 320, high, fill, r, mid ? 'none' : line) +
          t(x + 30, y + 54, 26, ['Solo', 'Team', 'Company'][i], col, 700) +
          t(x + 28, y + 136, 74, ['$9', '$24', '$60'][i], col, 700, 'Arial', 'start', -3) +
          small(x + 30, y + 172, 'PER MONTH', mid ? ink(a) : muted) +
          rep(
            busy ? 7 : 4,
            (n) =>
              path(
                'M' + (x + 32) + ' ' + (y + 216 + n * (busy ? 29 : 48)) + 'l6 7 12 -15',
                'none',
                mid ? ink(a) : b,
                4,
              ) +
              t(
                x + 62,
                y + 222 + n * (busy ? 29 : 48),
                busy ? 19 : 23,
                [
                  'Unlimited files',
                  'Shared folders',
                  'Version history',
                  'Guest links',
                  'Phone support',
                  'Audit log',
                  'Single sign-on',
                ][n],
                col,
              ),
          )
        )
      }) +
      btn(70, 616, 260, 'Start free', false) +
      btn(410, 650, 260, 'Choose Team') +
      btn(750, 616, 260, 'Contact sales', false),
  },
  {
    // Travel journal: taped prints at angles.
    tall: true,
    axes: ['shape'],
    draw: ({ a, b, c, fg, muted, variant: v, grain, r, rect, dot, path, t, title, group }) =>
      rep(4, (i) => {
        const [x, y, turn, col] = [
          [205, 288, -8, a],
          [478, 354, 7, b],
          [220, 560, 5, c],
          [470, 632, -5, a],
        ][i] as [number, number, number, string]
        const sky = [b, c, a, b][i]
        return group(
          rect(-138, -128, 288, 304, '#00000026', r / 2) +
            rect(-144, -136, 288, 304, '#ffffff', r / 2) +
            clip(
              'print' + i,
              rect(-124, -116, 248, 216, '#fff', r / 2.6),
              rect(-124, -116, 248, 216, col) +
                dot(30 - i * 20, -30, 46, sky) +
                path(
                  'M-124 ' + (20 + i * 8) + 'Q-60 ' + (-40 + grain) + ' 0 30T124 10V100H-124Z',
                  i % 2 ? '#264653' : '#2f5d50',
                ),
            ) +
            t(
              -120,
              142,
              22,
              ['Day one', 'The coast road', 'Lunch', 'Last light'][i],
              '#222',
              400,
              'Georgia',
            ) +
            rect(-46, -152, 92, 30, '#f3e2a9cc'),
          'translate(' + x + ' ' + y + ') rotate(' + (turn + (v - 2) * 1.5) + ')',
        )
      }) +
      title(40, 108, 82, ['Oaxaca', 'Shetland', 'Hokkaido', 'Puglia', 'Tasmania'][v]) +
      t(42, 872, 27, 'Eleven days, one bag, no plan', fg) +
      t(42, 906, 21, '42 photos', muted),
  },
  {
    // Podcast episode: a waveform the full width of the page.
    axes: ['shape', 'labels', 'priority'],
    draw: ({ a, b, c, fg, ink, variant: v, round, rect, dot, t, title, small, buttons }) =>
      rect(0, 0, 1080, 430, a) +
      small(42, 62, 'SMALL HOURS', ink(a)) +
      small(1038, 62, 'EPISODE ' + (41 + v), ink(a), 'end') +
      rep(54, (i) => {
        const high = 36 + Math.abs(Math.sin(i * 0.55 + v) * Math.cos(i * 0.21)) * 260
        return rect(
          42 + i * 18.6,
          255 - high / 2,
          11,
          high,
          i < 22 + v * 3 ? ink(a) : b,
          round ? 6 : 0,
        )
      }) +
      title(
        38,
        542,
        88,
        ['Night buses', 'Lost rivers', 'The long table', 'Radio island', 'Second jobs'][v],
      ) +
      t(44, 594, 27, 'With Dara Okafor   ·   48 minutes') +
      buttons(42, 646, 228, 'Play episode', 'Read transcript') +
      dot(946, 590, 92, c) +
      dot(946, 562, 36, fg) +
      rect(886, 606, 120, 60, fg, 30),
  },
  {
    // History timeline: a horizontal line with alternating notes.
    axes: ['shape', 'density'],
    hides: ['typography'],
    draw: ({
      a,
      b,
      c,
      fg,
      muted,
      sub,
      line,
      busy,
      variant: v,
      r,
      rect,
      dot,
      rule,
      t,
      title,
      small,
    }) => {
      const n = busy ? 7 : 4,
        step = 1000 / n
      return (
        title(40, 124, 92, ['Paper', 'Bridges', 'Bicycles', 'Clocks', 'Glass'][v] + ', a history') +
        rect(0, 424, 1080, 12, fg) +
        rep(n, (i) => {
          const x = 40 + i * step,
            up = i % 2 === 0,
            y = up ? 204 : 494
          return (
            rule(x + step / 2, up ? 380 : 430, x + step / 2, up ? 430 : 500, fg) +
            dot(x + step / 2, 430, busy ? 20 : 30, [a, b, c][i % 3]) +
            rect(x + 6, y, step - 12, 178, sub, r / 1.4, line) +
            t(
              x + (busy ? 18 : 26),
              y + (busy ? 48 : 66),
              busy ? 34 : 54,
              String(1790 + v * 7 + i * (busy ? 26 : 46)),
              fg,
              700,
            ) +
            t(
              x + (busy ? 18 : 26),
              y + (busy ? 88 : 112),
              busy ? 17 : 23,
              [
                'First mill',
                'Patent filed',
                'City model',
                'Factory line',
                'World fair',
                'Shortage',
                'Revival',
              ][i],
              fg,
            ) +
            t(
              x + (busy ? 18 : 26),
              y + (busy ? 114 : 144),
              busy ? 17 : 21,
              ['Leeds', 'Turin', 'Boston', 'Osaka', 'Paris', 'Oslo', 'Lisbon'][i],
              muted,
            )
          )
        }) +
        small(42, 728, 'DRAG TO TRAVEL', muted)
      )
    },
  },
  {
    // Plant care: a potted plant growing up the page.
    tall: true,
    axes: ['shape', 'labels', 'priority'],
    draw: ({
      a,
      b,
      c,
      fg,
      muted,
      sub,
      line,
      variant: v,
      r,
      rect,
      path,
      group,
      dot,
      t,
      title,
      small,
      buttons,
    }) =>
      dot(450, 330, 210, b) +
      rep(9, (i) =>
        group(
          path(
            'M0 0C-' + (46 + v * 5) + ' -80 -30 -190 0 -230C30 -190 ' + (46 + v * 5) + ' -80 0 0Z',
            i % 2 ? '#2f7a4f' : '#58a86b',
          ),
          'translate(450 470) rotate(' + (i * 22 - 88) + ') scale(' + (0.8 + (i % 3) * 0.16) + ')',
        ),
      ) +
      path('M350 450H550L522 630H378Z', a) +
      rect(338, 432, 224, 40, c, r / 3) +
      title(40, 110, 70, ['Calathea', 'Monstera', 'Ficus', 'Pothos', 'Aralia'][v]) +
      t(44, 156, 25, 'Kitchen window', muted) +
      rep(
        3,
        (i) =>
          rect(40 + i * 204, 660, 192, 126, sub, r, line) +
          small(58 + i * 204, 700, ['WATER', 'LIGHT', 'FEED'][i], muted) +
          t(58 + i * 204, 752, 29, ['Tuesday', 'Shade', 'Monthly'][i], fg, 700),
      ) +
      buttons(42, 826, 290, 'Mark watered', 'Move plant'),
  },
  {
    // Eyewear shop: oversized frames across a color band.
    axes: ['shape', 'labels', 'priority'],
    draw: ({ a, b, c, fg, ink, variant: v, round, rect, path, t, title, small, buttons }) => {
      const lens = round ? 150 : 26,
        fill = v % 2 ? b : c
      return (
        rect(0, 190, 1080, 370, a) +
        small(42, 60, 'OKULAR') +
        small(1038, 60, 'TRY ON AT HOME', fg, 'end') +
        title(38, 154, 84, ['Marlow', 'Otto', 'Vesper', 'Lina', 'Juno'][v]) +
        t(1038, 148, 40, '$' + (120 + v * 15), fg, 600, 'Arial', 'end') +
        path('M150 330L60 300M930 330L1020 300', 'none', '#15161a', 26) +
        rep(2, (i) =>
          rect(170 + i * 400, 232, 340, 286, fill, lens, '#15161a').replace(
            'stroke-width="2"',
            'stroke-width="26"',
          ),
        ) +
        path('M510 350Q540 316 570 350', 'none', '#15161a', 26) +
        rep(2, (i) =>
          path('M' + (250 + i * 400) + ' 440L' + (370 + i * 400) + ' 300', 'none', '#ffffff99', 20),
        ) +
        t(42, 616, 26, 'Hand-polished acetate, three sizes') +
        buttons(42, 650, 230, 'Add to bag', 'Try them on') +
        t(1038, 692, 24, 'Free returns', fg, 400, 'Arial', 'end')
      )
    },
  },
  {
    // Match score: the page split in two with giant numerals.
    axes: ['density'],
    hides: ['tone', 'backdrop'],
    draw: ({ a, b, fg, bg, ink, busy, variant: v, rect, t, title, small, path }) =>
      path('M0 0H600L480 ' + (busy ? 520 : 610) + 'H0Z', a) +
      path('M600 0H1080V' + (busy ? 520 : 610) + 'H480Z', b) +
      small(42, 60, 'SECOND HALF, ' + (61 + v * 4) + '’', ink(a)) +
      small(1038, 60, 'LEAGUE CUP', ink(b), 'end') +
      t(
        236,
        busy ? 340 : 400,
        busy ? 270 : 330,
        String((v + 2) % 5),
        ink(a),
        700,
        'Arial',
        'middle',
        -10,
      ) +
      t(
        824,
        busy ? 340 : 400,
        busy ? 270 : 330,
        String((v * 2 + 1) % 4),
        ink(b),
        700,
        'Arial',
        'middle',
        -10,
      ) +
      title(
        42,
        busy ? 456 : 538,
        72,
        ['Harbor', 'United', 'Rovers', 'Athletic', 'City'][v],
        ink(a),
      ) +
      title(
        1038,
        busy ? 456 : 538,
        72,
        ['Valley', 'Town', 'Wolves', 'Rangers', 'County'][v],
        ink(b),
        'end',
      ) +
      (busy
        ? rep(
            4,
            (i) =>
              t(
                540,
                566 + i * 48,
                21,
                ['Shots', 'Possession', 'Corners', 'Fouls'][i],
                fg,
                700,
                'Arial',
                'middle',
              ) +
              t(70, 566 + i * 48, 24, ['9', '54%', '6', '3'][i], fg, 700) +
              t(1010, 566 + i * 48, 24, ['5', '46%', '2', '7'][i], fg, 700, 'Arial', 'end') +
              rect(400 - [150, 130, 170, 80][i], 554 + i * 48, [150, 130, 170, 80][i], 14, a) +
              rect(680, 554 + i * 48, [90, 110, 60, 160][i], 14, b),
          )
        : t(42, 692, 30, 'Okoro 12’   Lind 48’', fg, 600) +
          t(1038, 692, 30, 'Mensah 33’', fg, 600, 'Arial', 'end')) +
      rect(0, 758, 1080, 2, bg),
  },
  {
    // Language lesson: a fanned stack of flash cards.
    tall: true,
    axes: ['shape', 'labels', 'priority'],
    draw: ({
      a,
      b,
      c,
      fg,
      muted,
      line,
      ink,
      variant: v,
      r,
      rect,
      t,
      title,
      small,
      group,
      buttons,
    }) =>
      rect(40, 52, 600, 14, line, 7) +
      rect(40, 52, 180 + v * 80, 14, a, 7) +
      small(40, 112, 'LESSON ' + (v + 4), muted) +
      small(640, 112, v + 5 + ' / 12', muted, 'end') +
      group(rect(-215, -270, 430, 540, c, r * 1.4), 'translate(372 440) rotate(11)') +
      group(rect(-215, -270, 430, 540, b, r * 1.4), 'translate(350 440) rotate(5)') +
      group(
        rect(-225, -280, 450, 560, a, r * 1.4) +
          title(
            0,
            0,
            92,
            ['bosque', 'fenêtre', 'Brücke', 'nuvola', 'floresta'][v],
            ink(a),
            'middle',
          ) +
          t(
            0,
            58,
            28,
            ['Spanish', 'French', 'German', 'Italian', 'Portuguese'][v],
            ink(a),
            400,
            'Arial',
            'middle',
          ) +
          small(0, 234, 'TAP TO TURN OVER', ink(a), 'middle'),
        'translate(330 440) rotate(-3)',
      ) +
      t(340, 780, 26, 'How well did you know it?', fg, 400, 'Arial', 'middle') +
      buttons(42, 822, 290, 'I knew it', 'Show again'),
  },
  {
    // Fundraiser: packed circles sized by gift.
    axes: ['labels', 'priority'],
    draw: ({ a, b, c, fg, muted, line, ink, variant: v, rect, dot, t, title, small, buttons }) => {
      const dots = [
        [760, 270, 190, a, '$12k'],
        [960, 490, 118, b, '$4k'],
        [690, 548, 128, c, '$5k'],
        [975, 130, 82, c, '$2k'],
        [845, 640, 78, a, '$2k'],
        [545, 420, 62, b, '$1k'],
        [560, 120, 50, a, ''],
        [1010, 660, 52, fg, ''],
        [560, 672, 40, b, ''],
      ] as const
      return (
        dots
          .map(
            ([x, y, s, col, text]) =>
              dot(v % 2 ? x : x + 10, y, s, col) +
              (text
                ? t(
                    v % 2 ? x : x + 10,
                    y + s * 0.14,
                    s * 0.42,
                    text,
                    ink(col),
                    700,
                    'Arial',
                    'middle',
                  )
                : ''),
          )
          .join('') +
        small(42, 64, 'COMMUNITY FUND') +
        title(38, 190, 88, ['Save the', 'Build the', 'Open the', 'Light the', 'Plant the'][v]) +
        title(38, 280, 88, ['pool', 'library', 'kitchen', 'stage', 'park'][v]) +
        t(42, 372, 58, '$' + (26 + v) + ',400', fg, 700) +
        t(42, 410, 24, 'raised of $40,000', muted) +
        rect(42, 446, 400, 20, line, 10) +
        rect(42, 446, 260 + v * 12, 20, a, 10) +
        t(42, 520, 24, '318 neighbors so far') +
        buttons(42, 642, 196, 'Give today', 'Share page')
      )
    },
  },
  {
    // Book cover: pure geometry with the title at the foot.
    tall: true,
    axes: ['shape'],
    draw: ({ a, b, c, fg, round, variant: v, rect, dot, path, t, title }) =>
      rep(12, (i) => {
        const x = 40 + (i % 3) * 200,
          y = 40 + Math.floor(i / 3) * 150,
          kind = (i * 3 + v * 2 + Math.floor(i / 3)) % 5,
          col = [a, b, c, fg][(i + v) % 4],
          under = [b, c, a, a][(i + v) % 4]
        return (
          rect(x, y, 200, 150, under, round ? 44 : 0) +
          [
            dot(x + 100, y + 75, 62, col),
            path(
              'M' + x + ' ' + (y + 150) + 'L' + (x + 200) + ' ' + y + 'V' + (y + 150) + 'Z',
              col,
            ),
            path(
              'M' + x + ' ' + (y + 150) + 'A150 150 0 0 1 ' + (x + 150) + ' ' + y + 'H' + x + 'Z',
              col,
            ),
            rep(4, (n) => rect(x + 12 + n * 48, y + 14, 26, 122, col, round ? 13 : 0)),
            dot(x + 100, y + 75, 66, col) + dot(x + 100, y + 75, 28, under),
          ][kind]
        )
      }) +
      title(38, 748, 80, ['The Weight', 'A Theory', 'Seven', 'Notes on', 'Against'][v]) +
      title(
        38,
        828,
        80,
        ['of Paper', 'of Doors', 'Gardens', 'Color', 'Straight Lines'][v].slice(0, 14),
      ) +
      t(42, 888, 27, ['Lena Fitch', 'Omar Reyes', 'Ada Holm', 'Jun Park', 'Cleo Marsh'][v]),
  },
  {
    // Hotel booking: a row of arches over a booking bar.
    axes: ['shape', 'labels', 'priority'],
    draw: ({
      a,
      b,
      c,
      fg,
      bg,
      muted,
      sub,
      line,
      round,
      variant: v,
      r,
      rect,
      dot,
      rule,
      t,
      title,
      small,
      btn,
    }) =>
      title(
        540,
        128,
        100,
        ['Casa Lume', 'The Alder', 'Hotel Mar', 'Villa Nord', 'Riad Sol'][v],
        fg,
        'middle',
      ) +
      small(540, 172, 'TWELVE ROOMS BY THE SEA', muted, 'middle') +
      rep(5, (i) => {
        const x = 40 + i * 204,
          high = 260 + ((i + v) % 3) * 44
        return (
          rect(x, 560 - high, 184, high, [a, b, c][(i + v) % 3], round ? 92 : 0) +
          rect(x, 460, 184, 100, [a, b, c][(i + v) % 3]) +
          dot(x + 92, 560 - high + 100, 40, i % 2 ? bg : fg) +
          rect(x + 52, 460, 80, 100, i % 2 ? fg : bg, 0)
        )
      }) +
      rect(40, 594, 1000, 126, sub, r, line) +
      rep(
        3,
        (i) =>
          small(72 + i * 200, 640, ['ARRIVE', 'LEAVE', 'GUESTS'][i], muted) +
          t(72 + i * 200, 684, 28, ['12 June', '16 June', '2 adults'][i], fg, 700) +
          (i ? rule(48 + i * 200, 618, 48 + i * 200, 696) : ''),
      ) +
      btn(660, 626, 170, 'See rooms', false) +
      btn(844, 626, 170, 'Book stay'),
  },
  {
    // Sign in page: half pattern, half form.
    axes: ['shape', 'labels', 'priority'],
    draw: ({
      a,
      b,
      c,
      fg,
      muted,
      sub,
      line,
      round,
      variant: v,
      r,
      rect,
      dot,
      t,
      title,
      small,
      btn,
    }) => {
      const x = v % 2 ? 620 : 40,
        art = v % 2 ? 0 : 540
      return (
        clip(
          'half',
          rect(art, 0, 540, 760, '#fff'),
          rect(art, 0, 540, 760, a) +
            rep(48, (i) => {
              const px = art + 45 + (i % 6) * 90,
                py = 47 + Math.floor(i / 6) * 95,
                col = (i + v + Math.floor(i / 6)) % 3 ? b : c
              return (i * 7 + v) % 4
                ? round
                  ? dot(px, py, 36, col)
                  : rect(px - 34, py - 34, 68, 68, col)
                : ''
            }),
        ) +
        small(x, 78, ['PARCEL', 'LEDGER', 'ATLAS', 'HARBOR', 'MINT'][v]) +
        title(
          x - 3,
          232,
          80,
          ['Hello again', 'Welcome', 'Come on in', 'Step inside', 'Sign in'][v],
        ) +
        t(x, 282, 24, 'Use your work email to continue.', muted) +
        rep(
          2,
          (i) =>
            t(x, 352 + i * 118, 21, ['Email', 'Password'][i], fg, 600) +
            rect(x, 368 + i * 118, 420, 62, sub, r / 1.6, line) +
            t(x + 20, 407 + i * 118, 22, ['sam@example.com', '••••••••••'][i], muted),
        ) +
        btn(x, 588, 202, 'Sign in') +
        btn(x + 218, 588, 202, 'New account', false) +
        t(x, 702, 20, 'Forgot your password?', fg)
      )
    },
  },
  {
    // Client invoice: a ledger with one big total.
    tall: true,
    axes: ['density', 'shape'],
    draw: ({ a, fg, muted, sub, line, ink, busy, variant: v, r, rect, rule, t, title, small }) =>
      rect(0, 0, 680, 22, a) +
      title(40, 128, 88, 'Invoice') +
      t(640, 96, 24, 'No. 02' + (v + 41), fg, 600, 'Arial', 'end') +
      t(640, 128, 22, 'Due 30 June', muted, 400, 'Arial', 'end') +
      small(42, 196, 'BILLED TO', muted) +
      t(
        42,
        232,
        26,
        ['Oak and Ivy', 'Studio Pilar', 'Fenn Records', 'Marsh Dairy', 'Cobalt Cycles'][v],
        fg,
        600,
      ) +
      rule(40, 274, 640, 274, fg) +
      rep(busy ? 9 : 4, (i) => {
        const step = busy ? 44 : 98,
          y = 274 + step * (i + 0.62)
        return (
          t(
            42,
            y,
            busy ? 21 : 26,
            [
              'Logo drawings',
              'Packaging',
              'Two photo days',
              'Printing',
              'Web pages',
              'Icons',
              'Travel',
              'Fonts',
              'Proofs',
            ][i],
          ) +
          t(
            638,
            y,
            busy ? 21 : 26,
            ['$900', '$1,400', '$1,100', '$640', '$2,200', '$380', '$120', '$90', '$160'][i],
            fg,
            600,
            'Arial',
            'end',
          ) +
          rule(40, 274 + step * (i + 1), 640, 274 + step * (i + 1), line)
        )
      }) +
      rect(40, 704, 600, 138, a, r) +
      t(72, 784, 26, 'Total due', ink(a), 600) +
      t(608, 794, 64, busy ? '$6,990' : '$4,040', ink(a), 700, 'Arial', 'end') +
      rect(40, 862, 600, 44, sub, r / 2, line) +
      t(60, 891, 19, 'Bank transfer or card. Thank you.', muted),
  },
  {
    // Game leaderboard: a podium.
    tall: true,
    axes: ['shape', 'density'],
    draw: ({
      a,
      b,
      c,
      fg,
      bg,
      muted,
      sub,
      line,
      ink,
      busy,
      round,
      variant: v,
      r,
      rect,
      dot,
      t,
      title,
    }) =>
      title(
        340,
        108,
        72,
        ['Top players', 'This week', 'Finals', 'High scores', 'Winners'][v],
        fg,
        'middle',
      ) +
      rep(3, (i) => {
        const x = [240, 40, 440][i],
          y = [300, 370, 420][i],
          fill = [a, b, c][i]
        return (
          rect(x, y, 200, 590 - y, fill, round ? 26 : 0) +
          rect(x, 540, 200, 50, fill) +
          t(x + 100, y + 104, 84, String(i + 1), ink(fill), 700, 'Arial', 'middle') +
          dot(x + 100, y - 78, 56, fill) +
          dot(x + 80, y - 86, 7, ink(fill)) +
          dot(x + 120, y - 86, 7, ink(fill)) +
          rect(x + 78, y - 64, 44, 9, ink(fill), 4)
        )
      }) +
      rep(busy ? 6 : 3, (i) => {
        const step = busy ? 52 : 104,
          y = 606 + i * step
        return (
          rect(40, y, 600, step - 8, sub, r / (busy ? 2.4 : 1.2), line) +
          t(64, y + step / 2 + 4, busy ? 21 : 28, String(i + 4), muted, 700) +
          t(
            116,
            y + step / 2 + 4,
            busy ? 21 : 28,
            ['Nova', 'Pixel', 'Tango', 'Echo', 'Lux', 'Moth'][(i + v) % 6],
            fg,
            700,
          ) +
          t(
            616,
            y + step / 2 + 4,
            busy ? 21 : 28,
            String(8420 - i * 317 - v * 40),
            fg,
            400,
            'Arial',
            'end',
          )
        )
      }) +
      rect(0, 930, 680, 2, bg),
  },
  {
    // Film festival: full-width bands, one per screening.
    axes: ['density'],
    hides: ['backdrop'],
    draw: ({ a, b, c, fg, ink, bg, busy, variant: v, rect, t, title, small }) => {
      const n = busy ? 7 : 4,
        high = 560 / n
      return (
        title(38, 136, 112, ['Reel Week', 'Night Reel', 'Shorts', 'New Voices', 'First Cut'][v]) +
        small(1038, 84, '14 – 21 SEPTEMBER', fg, 'end') +
        small(1038, 126, 'SCREEN ONE', fg, 'end') +
        rep(n, (i) => {
          const fill = [a, b, c, fg][(i + v) % 4],
            y = 200 + i * high
          return (
            rect(0, y, 1080, high + 1, fill) +
            t(
              42,
              y + high / 2 + 14,
              busy ? 30 : 44,
              ['14:00', '15:30', '17:15', '19:00', '20:45', '22:10', '23:55'][i],
              ink(fill),
              400,
            ) +
            t(
              240,
              y + high / 2 + 14,
              busy ? 32 : 52,
              [
                'Low Tide',
                'Paper Moons',
                'The Understudy',
                'Ninth Floor',
                'Good Dog',
                'Static',
                'Afterlight',
              ][(i + v) % 7],
              ink(fill),
              700,
            ) +
            t(
              1038,
              y + high / 2 + 12,
              busy ? 21 : 26,
              ['94 min', '12 min', '71 min', '108 min'][i % 4],
              ink(fill),
              400,
              'Arial',
              'end',
            )
          )
        }) +
        rect(0, 758, 1080, 2, bg)
      )
    },
  },
  {
    // Paint colors: tall chips across the page.
    axes: ['shape', 'density', 'labels', 'priority'],
    draw: ({ a, b, c, fg, ink, busy, variant: v, r, rect, t, title, small, buttons }) => {
      const n = busy ? 10 : 5,
        step = 1000 / n
      return (
        rep(n, (i) => {
          const base = [a, b, c, fg, b, a, c, b, fg, a][(i + v) % 10],
            wash = [
              '',
              '',
              '',
              '',
              '#ffffff66',
              '#00000033',
              '#ffffff55',
              '#00000022',
              '#ffffff44',
              '#ffffff77',
            ][(i + v) % 10],
            x = 40 + i * step,
            lift = i % 2 ? 36 : 0
          return (
            rect(x + 5, 40 + lift, step - 10, 380, base, r) +
            (wash ? rect(x + 5, 40 + lift, step - 10, 380, wash, r) : '') +
            (busy
              ? small(x + step / 2, 390 + lift, String(110 + i * 7), ink(base), 'middle')
              : t(
                  x + 26,
                  386 + lift,
                  23,
                  ['Clay', 'Tide', 'Pollen', 'Soot', 'Linen'][i],
                  ink(base),
                  700,
                ))
          )
        }) +
        title(
          38,
          572,
          88,
          ['Room by room', 'Quiet walls', 'New season', 'Loud corners', 'True color'][v],
        ) +
        t(42, 616, 25, 'Mixed to order in 2.5 litre tins') +
        buttons(42, 652, 220, 'Order samples', 'Find a store') +
        t(1038, 692, 30, 'From $38', fg, 600, 'Arial', 'end')
      )
    },
  },
]
export const tall = [
  1,
  5,
  6,
  8,
  11,
  ...layouts.flatMap((layout, i) => (layout.tall ? [i + 12] : [])),
]
