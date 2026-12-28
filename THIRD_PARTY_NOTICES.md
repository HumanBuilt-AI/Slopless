# Third-party notices

These parts of Slopless belong to other people. Each keeps its own license, and the [Slopless copyright notice](LICENSE) does not cover them. Update this list when you add or remove one.

## Code and icons copied or adapted here

| Work | Where | License |
| --- | --- | --- |
| [React Bits](https://reactbits.dev/) by David Haz | Flip Card, Glass Surface, Gooey Nav, Grainient, Infinite Menu, Key Reveal, Source Stack, Specular Button and Branched Menu, adapted in `src/app` | [MIT with Commons Clause](public/react-bits-license.txt). Free to use inside a product. The components can't be sold or redistributed on their own. |
| [Lucide](https://lucide.dev/) | Several outlines in `src/app/line-icon.tsx`, plus the `lucide-react` package | ISC, with some icons under MIT, below |
| [Lobe Icons](https://github.com/lobehub/lobe-icons) | Agent marks in `src/app/agent-mark.tsx` | MIT, below |

The Claude, Codex, Antigravity, Google and Apple marks are trademarks of their owners. An icon license doesn't grant trademark rights.

## Fonts

All are under the [SIL Open Font License 1.1](https://openfontlicense.org/). The full text comes with each package.

- Big Shoulders, copyright 2019 The Big Shoulders Project Authors
- Figtree, copyright 2022 The Figtree Project Authors
- Gabarito, copyright 2023 The Gabarito Project Authors
- Instrument Sans, copyright 2022 The Instrument Sans Project Authors

## Photographs

Six example designs in `public/examples` use photographs from Unsplash under the [Unsplash License](https://unsplash.com/license). The [README](README.md#starter-material) links each original.

## Real designs in Gut Check

The images in `public/gut` were cropped and resized for Gut Check. Each entry in `src/lib/gut-photos.ts` names the maker and links to the source.

| Images | Source | License |
| --- | --- | --- |
| 83 posters made for the Works Progress Administration, 1936 to 1941 | [Library of Congress](https://www.loc.gov/collections/works-progress-administration-posters/) | No known restrictions on publication |
| 24 posters, covers, prints and textiles | [Art Institute of Chicago](https://www.artic.edu/open-access/open-access-images) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 38 website theme previews | [WordPress.org theme directory](https://wordpress.org/themes/) | [GPL-2.0-or-later or compatible](https://www.gnu.org/licenses/old-licenses/gpl-2.0.html) |
| 11 app screenshots | [F-Droid](https://f-droid.org/) | The license of each app, below |

App screenshots come from these projects, which publish their source code:

- [Breezy Weather](https://github.com/breezy-weather/breezy-weather) by Breezy Weather contributors, LGPL-3.0-only
- [Calculator You](https://github.com/forzzzzz/Calculator-You) by Marktka, GPL-3.0-only
- [Clock You](https://github.com/you-apps/ClockYou) by You Apps, GPL-3.0-only
- [Gramophone](https://github.com/FoedusProgramme/Gramophone) by Akane Foundation contributors, GPL-3.0-or-later
- [Kanji Dojo](https://github.com/syt0r/Kanji-Dojo) by Yaroslav Shuliak, GPL-3.0-or-later
- [KitchenOwl](https://github.com/TomBursch/kitchenowl) by Tom Bursch, AGPL-3.0-only
- [Loop Habit Tracker](https://github.com/iSoron/uhabits) by Alinson Xavier, GPL-3.0-only
- [MorphCook](https://github.com/TheMorpheus407/morphcook-refined) by Cedric Mössner, MIT
- [Pappus Travel Planner](https://github.com/Calyptra-Software/PappusTravelPlanner) by Calyptra Software, GPL-3.0-or-later
- [Sudoku](https://github.com/zakharenka/sudoku-android) by Aliaksandr Zakharenka, GPL-3.0-or-later

App and theme names are trademarks of their owners. Showing them here doesn't mean they endorse Slopless.

## Packages

Packages installed by npm, such as Next.js, React and three.js, keep the license in their own folder under `node_modules`. `package-lock.json` names the license of each one.

## License texts

### Lucide

```text
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### Lobe Icons

```text
MIT License

Copyright (c) 2023 LobeHub

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Portable brief fonts

The static faces in `public/brief-fonts` are distributed with individual SIL Open Font License notices in that directory. The Slopless faces are Latin instances of Fontsource Variable Figtree (400, 600, 700), Syne (560) and Gabarito (720). Syne uses the print reference version from @fontsource-variable/syne 6.0.0. The optional specimens are Latin subsets of [Cormorant Garamond](https://github.com/google/fonts/tree/main/ofl/cormorantgaramond) and [Inter](https://github.com/google/fonts/tree/main/ofl/inter), both at 400. Static instances were prepared using FontTools with non-weight axes at default values.
