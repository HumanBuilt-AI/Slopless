import { axisKeys, type Axis, type Side } from './gut-pairs'

// Real designs for Gut Check, stored in public/gut as <id>.webp.
type Kind = 'poster' | 'cover' | 'print' | 'textile' | 'website' | 'app'
export type Photo = {
  id: string
  kind: Kind
  name: string
  by: string
  source: keyof typeof sources
  // The item's own ID at its source, which completes the link.
  ref: string
  width: number
  height: number
  // Labeled by eye. A trait is left out when the image is a close call.
  traits: Partial<Record<Axis, Side>>
}
const sources = {
  loc: ['Library of Congress', 'https://www.loc.gov/item/'],
  artic: ['Art Institute of Chicago', 'https://www.artic.edu/artworks/'],
  wordpress: ['WordPress.org', 'https://wordpress.org/themes/'],
  fdroid: ['F-Droid', 'https://f-droid.org/packages/'],
} as const
const kinds: Record<Kind, string> = {
  poster: 'Poster',
  cover: 'Cover',
  print: 'Print',
  textile: 'Textile',
  website: 'Website theme',
  app: 'App',
}

// prettier-ignore
export const photos: Photo[] = [
  { id: 'the-amazing-dr-clitterhouse', kind: 'poster', name: 'The Amazing Dr. Clitterhouse', by: 'Federal Art Project, 1936–1938', source: 'loc', ref: '98507342', width: 494, height: 625, traits: { type: 1, color: 1, tone: 1, backdrop: 0, scale: 0 } },
  { id: 'carmen', kind: 'poster', name: 'Carmen', by: 'Federal Art Project, 1936–1941', source: 'loc', ref: '98518985', width: 392, height: 625, traits: { density: 1, color: 1, tone: 0, backdrop: 0, scale: 0 } },
  { id: 'the-chocolate-soldier', kind: 'poster', name: 'The Chocolate Soldier', by: 'Federal Art Project, 1936–1939', source: 'loc', ref: '98507266', width: 493, height: 624, traits: { tone: 0, backdrop: 0 } },
  { id: 'fort-marion', kind: 'poster', name: 'Fort Marion', by: 'C. Don Powell, about 1938', source: 'loc', ref: '2007676130', width: 730, height: 994, traits: { color: 0, scale: 1 } },
  { id: 'grand-canyon', kind: 'poster', name: 'Grand Canyon', by: 'C. Don Powell, about 1938', source: 'loc', ref: '2007676131', width: 717, height: 978, traits: { type: 1, scale: 1 } },
  { id: 'green-grow-the-lilacs', kind: 'poster', name: 'Green Grow the Lilacs', by: 'Federal Art Project, 1937', source: 'loc', ref: '98517720', width: 384, height: 624, traits: { density: 1, tone: 0, backdrop: 0, scale: 0 } },
  { id: 'lassen-volcanic', kind: 'poster', name: 'Lassen Volcanic', by: 'C. Don Powell, about 1938', source: 'loc', ref: '2007676132', width: 717, height: 975, traits: { type: 1, backdrop: 1, scale: 1 } },
  { id: 'the-weavers', kind: 'poster', name: 'The Weavers', by: 'Federal Art Project, 1936–1941', source: 'loc', ref: '98517805', width: 400, height: 623, traits: { density: 1, tone: 1, backdrop: 0, scale: 0 } },
  { id: 'yellowstone', kind: 'poster', name: 'Yellowstone', by: 'C. Don Powell, about 1938', source: 'loc', ref: '2007676133', width: 713, height: 969, traits: { type: 1, color: 0, scale: 1 } },
  { id: 'zion', kind: 'poster', name: 'Zion', by: 'Federal Art Project, 1939', source: 'loc', ref: '2007676134', width: 715, height: 976, traits: { type: 1, color: 0, scale: 1 } },
  { id: 'farm-and-home-week', kind: 'poster', name: 'Farm and Home Week', by: 'Federal Art Project, 1941', source: 'loc', ref: '92500875', width: 602, height: 949, traits: { color: 1, backdrop: 0 } },
  { id: 'art-classes-for-children', kind: 'poster', name: 'Art Classes for Children', by: 'Federal Art Project, 1940', source: 'loc', ref: '98508315', width: 396, height: 626, traits: { density: 0, tone: 0, backdrop: 0 } },
  { id: 'exhibition-of-graphic-arts', kind: 'poster', name: 'Exhibition of Graphic Arts', by: 'Federal Art Project, 1936–1941', source: 'loc', ref: '98518242', width: 415, height: 624, traits: { type: 1, density: 0, color: 0, tone: 0, backdrop: 0, scale: 1 } },
  { id: 'exhibition-of-paintings', kind: 'poster', name: 'Exhibition of Paintings', by: 'Federal Art Project, 1936–1941', source: 'loc', ref: '98518245', width: 414, height: 624, traits: { type: 1, tone: 0 } },
  { id: 'index-of-american-design', kind: 'poster', name: 'Index of American Design', by: 'Federal Art Project, 1936–1939', source: 'loc', ref: '98517902', width: 412, height: 620, traits: { color: 1, backdrop: 0 } },
  { id: 'poster-show-at-hull-house', kind: 'poster', name: 'Poster Show at Hull House', by: 'Federal Art Project, 1936–1940', source: 'loc', ref: '98509552', width: 557, height: 891, traits: { density: 1, color: 1, tone: 0 } },
  { id: 'the-drama-of-the-heavens', kind: 'poster', name: 'The Drama of the Heavens', by: 'Federal Art Project, 1939', source: 'loc', ref: '98508993', width: 516, height: 841, traits: { type: 1, density: 0, color: 1, tone: 1, backdrop: 0, scale: 1 } },
  { id: 'careers-ahead', kind: 'poster', name: 'Careers Ahead', by: 'Federal Art Project, 1936–1939', source: 'loc', ref: '98517916', width: 664, height: 1000, traits: { density: 0, color: 1, backdrop: 0 } },
  { id: 'buckingham-fountain', kind: 'poster', name: 'Buckingham Fountain', by: 'John Buczak, 1939', source: 'loc', ref: '97502889', width: 554, height: 887, traits: { type: 1, color: 1, tone: 1, scale: 1 } },
  { id: 'american-painting-and-sculpture', kind: 'poster', name: 'American Painting and Sculpture', by: 'Federal Art Project, 1936–1939', source: 'loc', ref: '98510009', width: 448, height: 624, traits: { type: 1, color: 1, tone: 1, scale: 0 } },
  { id: 'pet-show', kind: 'poster', name: 'Pet Show', by: 'Arlington Gregg, 1936–1939', source: 'loc', ref: '98510115', width: 473, height: 753, traits: { type: 1, color: 1, backdrop: 0, scale: 0 } },
  { id: 'rain-is-bad-for-a-book', kind: 'poster', name: 'Rain Is Bad for a Book', by: 'Federal Art Project, 1936–1940', source: 'loc', ref: '2011645390', width: 777, height: 996, traits: { density: 0, color: 0, backdrop: 0, scale: 1 } },
  { id: 'the-job-of-being-a-parent', kind: 'poster', name: 'The Job of Being a Parent', by: 'Federal Art Project, 1936–1939', source: 'loc', ref: '98517928', width: 414, height: 622, traits: { type: 1, tone: 0, backdrop: 0 } },
  { id: 'brookfield-zoo', kind: 'poster', name: 'Brookfield Zoo', by: 'Charles Raymond Long, 1936–1938', source: 'loc', ref: '98513301', width: 541, height: 883, traits: { color: 0, backdrop: 0 } },
  { id: 'exhibition-of-art-by-children', kind: 'poster', name: 'Exhibition of Art by Children', by: 'Federal Art Project, 1936–1940', source: 'loc', ref: '98513327', width: 392, height: 621, traits: { color: 0, tone: 0, backdrop: 0 } },
  { id: 'sculpture-exhibition', kind: 'poster', name: 'Sculpture Exhibition', by: 'Erel Osborn, 1939', source: 'loc', ref: '98513359', width: 394, height: 622, traits: { color: 0, tone: 0 } },
  { id: 'interior-decoration', kind: 'poster', name: 'Interior Decoration', by: 'Federal Art Project, 1936–1940', source: 'loc', ref: '98518265', width: 437, height: 619, traits: { type: 1, density: 0, color: 1 } },
  { id: 'ceiling-zero', kind: 'poster', name: 'Ceiling Zero', by: 'Federal Art Project, 1936–1939', source: 'loc', ref: '98508376', width: 389, height: 616, traits: { type: 1, density: 1, color: 1, backdrop: 0, scale: 0 } },
  { id: 'once-upon-a-time', kind: 'poster', name: 'Once Upon a Time', by: 'Kenneth Whitley, 1936–1939', source: 'loc', ref: '98518274', width: 415, height: 625, traits: { type: 1, density: 0, backdrop: 0, scale: 1 } },
  { id: 'national-art-week', kind: 'poster', name: 'National Art Week', by: 'Federal Art Project, 1936–1941', source: 'loc', ref: '98512355', width: 389, height: 618, traits: { color: 1, backdrop: 0 } },
  { id: 'photographs', kind: 'poster', name: 'Photographs', by: 'Federal Art Project, 1936–1941', source: 'loc', ref: '98512391', width: 393, height: 620, traits: { type: 0, density: 1, color: 0 } },
  { id: 'water-colors', kind: 'poster', name: 'Water Colors', by: 'Federal Art Project, 1936–1940', source: 'loc', ref: '98512493', width: 395, height: 621, traits: { density: 0, color: 0, tone: 0, backdrop: 0 } },
  { id: 'art-and-mrs-bottle', kind: 'poster', name: 'Art and Mrs. Bottle', by: 'Federal Art Project, 1936–1941', source: 'loc', ref: '2001695222', width: 435, height: 640, traits: { type: 1, tone: 0, backdrop: 0 } },
  { id: 'wpa-exhibit', kind: 'poster', name: 'WPA Exhibit', by: 'Federal Art Project, 1939', source: 'loc', ref: '98517992', width: 446, height: 624, traits: { type: 0, density: 1, color: 1, backdrop: 0, scale: 0 } },
  { id: 'national-print-exhibition', kind: 'poster', name: 'National Print Exhibition', by: 'Federal Art Project, 1936–1937', source: 'loc', ref: '98513150', width: 399, height: 624, traits: { type: 1, color: 0, tone: 0 } },
  { id: 'mural-studies', kind: 'poster', name: 'Mural Studies', by: 'Federal Art Project, 1936–1937', source: 'loc', ref: '98513156', width: 391, height: 617, traits: { density: 1, tone: 0, scale: 0 } },
  { id: 'general-exhibition', kind: 'poster', name: 'General Exhibition', by: 'Federal Art Project, 1936–1937', source: 'loc', ref: '98513158', width: 393, height: 618, traits: { density: 0, tone: 0, backdrop: 0, scale: 0 } },
  { id: 'wpa-exhibition', kind: 'poster', name: 'WPA Exhibition', by: 'Federal Art Project, 1936–1938', source: 'loc', ref: '98513179', width: 593, height: 938, traits: { density: 0, backdrop: 0 } },
  { id: 'water-colors-boston', kind: 'poster', name: 'Water Colors, Boston', by: 'Ben Nason, 1939', source: 'loc', ref: '98517981', width: 445, height: 621, traits: { type: 1, color: 0, tone: 0 } },
  { id: 'posters', kind: 'poster', name: 'Posters', by: 'Russell W. West, 1936–1938', source: 'loc', ref: '98513188', width: 393, height: 622, traits: { density: 1, tone: 0, scale: 0 } },
  { id: 'kalamazoo-institute-of-arts', kind: 'poster', name: 'Kalamazoo Institute of Arts', by: 'Federal Art Project, 1936–1941', source: 'loc', ref: '98513264', width: 399, height: 632, traits: { type: 1, density: 1 } },
  { id: 'new-york-municipal-airports', kind: 'poster', name: 'New York Municipal Airports', by: 'Federal Art Project, 1936–1937', source: 'loc', ref: '96510345', width: 779, height: 990, traits: { type: 1, color: 0, backdrop: 0, scale: 1 } },
  { id: 'composers-forum', kind: 'poster', name: 'Composers’ Forum', by: 'Federal Art Project, 1937', source: 'loc', ref: '98513497', width: 394, height: 622, traits: { type: 1, density: 0, color: 0, tone: 0, backdrop: 0, scale: 1 } },
  { id: 'dont-kill-our-wild-life', kind: 'poster', name: 'Don’t Kill Our Wild Life', by: 'Federal Art Project, 1936–1940', source: 'loc', ref: '92509203', width: 775, height: 991, traits: { type: 1, tone: 1 } },
  { id: 'free-classes-for-adults', kind: 'poster', name: 'Free Classes for Adults', by: 'Federal Art Project, 1936–1939', source: 'loc', ref: '98513627', width: 981, height: 510, traits: { type: 1, density: 1, color: 0, backdrop: 0 } },
  { id: 'halloween-skating-carnival', kind: 'poster', name: 'Halloween Skating Carnival', by: 'Federal Art Project, 1936', source: 'loc', ref: '98518535', width: 487, height: 627, traits: { type: 1, tone: 1, backdrop: 0 } },
  { id: 'model-yacht-races', kind: 'poster', name: 'Model Yacht Races', by: 'Federal Art Project, 1936–1937', source: 'loc', ref: '98513938', width: 382, height: 610, traits: { type: 1, density: 0, backdrop: 0 } },
  { id: 'murals-for-the-community', kind: 'poster', name: 'Murals for the Community', by: 'Federal Art Project, 1936–1938', source: 'loc', ref: '98513947', width: 612, height: 390, traits: { type: 1, density: 1, color: 0, tone: 1, backdrop: 0, scale: 0 } },
  { id: 'planned-housing', kind: 'poster', name: 'Planned Housing', by: 'Federal Art Project, 1936–1938', source: 'loc', ref: '98518564', width: 766, height: 979, traits: { color: 0, backdrop: 0 } },
  { id: '6-8', kind: 'poster', name: '6 + 8', by: 'Federal Art Project, 1936–1941', source: 'loc', ref: '98514560', width: 392, height: 616, traits: { density: 0, color: 0, tone: 0, backdrop: 0, scale: 1 } },
  { id: 'skiing-in-the-east', kind: 'poster', name: 'Skiing in the East', by: 'Federal Art Project, 1936–1939', source: 'loc', ref: '98514616', width: 414, height: 640, traits: { density: 1, tone: 0 } },
  { id: 'work-promotes-confidence', kind: 'poster', name: 'Work Promotes Confidence', by: 'Federal Art Project, 1936–1941', source: 'loc', ref: '98518393', width: 445, height: 640, traits: { tone: 0, backdrop: 0, scale: 0 } },
  { id: 'posters-exhibition', kind: 'poster', name: 'Posters Exhibition', by: 'Richard Floethe, 1936–1941', source: 'loc', ref: '98516454', width: 393, height: 623, traits: { color: 0, tone: 0 } },
  { id: 'print-making', kind: 'poster', name: 'Print Making', by: 'Federal Art Project, 1936–1941', source: 'loc', ref: '98514352', width: 565, height: 894, traits: { type: 0, color: 0, backdrop: 0 } },
  { id: 'oil-paintings', kind: 'poster', name: 'Oil Paintings', by: 'Richard Floethe, 1936–1941', source: 'loc', ref: '98513588', width: 396, height: 624, traits: { type: 1, density: 1, color: 0, tone: 0 } },
  { id: 'see-america-tepees', kind: 'poster', name: 'See America: Tepees', by: 'Richard Halls, 1936–1938', source: 'loc', ref: '96503139', width: 616, height: 791, traits: { type: 1, color: 0, scale: 1 } },
  { id: 'whos-who-in-the-zoo', kind: 'poster', name: 'Who’s Who in the Zoo', by: 'Federal Art Project, 1936–1937', source: 'loc', ref: '98514973', width: 393, height: 620, traits: { type: 1, density: 0, color: 0, tone: 0, backdrop: 0 } },
  { id: 'on-the-rocks', kind: 'poster', name: 'On the Rocks', by: 'Federal Art Project, 1936–1939', source: 'loc', ref: '98516604', width: 395, height: 622, traits: { type: 0, color: 0, scale: 0 } },
  { id: 'songs-and-piano-music', kind: 'poster', name: 'Songs and Piano Music', by: 'Federal Art Project, 1936–1941', source: 'loc', ref: '98516606', width: 395, height: 619, traits: { type: 1, density: 1, color: 0, backdrop: 0 } },
  { id: 'discover-puerto-rico', kind: 'poster', name: 'Discover Puerto Rico', by: 'Federal Art Project, 1936–1940', source: 'loc', ref: '98518614', width: 777, height: 983, traits: { scale: 1 } },
  { id: 'see-america-arch', kind: 'poster', name: 'See America: Arch', by: 'Frank S. Nicholson, 1936–1939', source: 'loc', ref: '93505613', width: 772, height: 983, traits: { type: 1, backdrop: 1, scale: 1 } },
  { id: 'water-carnival', kind: 'poster', name: 'Water Carnival', by: 'Mary E. Palmer, 1936', source: 'loc', ref: '98518636', width: 497, height: 627, traits: { type: 1, density: 1, color: 1, backdrop: 0 } },
  { id: 'indian-art-of-the-united-states', kind: 'poster', name: 'Indian Art of the United States', by: 'Federal Art Project, 1936–1941', source: 'loc', ref: '98516629', width: 390, height: 616, traits: { type: 1, backdrop: 1 } },
  { id: 'they-like-winter-in-new-york', kind: 'poster', name: 'They Like Winter in New York', by: 'Jack Rivolta, 1936–1941', source: 'loc', ref: '96508548', width: 482, height: 617, traits: { type: 1, color: 1, backdrop: 0, scale: 1 } },
  { id: 'free-symphony-concerts', kind: 'poster', name: 'Free Symphony Concerts', by: 'Federal Art Project, 1936–1941', source: 'loc', ref: '98516711', width: 402, height: 630, traits: { type: 1, density: 0, tone: 0, backdrop: 0 } },
  { id: 'art-exhibition', kind: 'poster', name: 'Art Exhibition', by: 'Jerome Henry Rothstein, 1936–1938', source: 'loc', ref: '98516718', width: 390, height: 614, traits: { type: 0, backdrop: 0 } },
  { id: 'color-lithography', kind: 'poster', name: 'Color Lithography', by: 'Jerome Henry Rothstein, 1936–1939', source: 'loc', ref: '98516682', width: 565, height: 889, traits: { type: 0, density: 0, color: 0, tone: 0 } },
  { id: 'see-america-montana', kind: 'poster', name: 'See America: Montana', by: 'Jerome Henry Rothstein, 1936–1938', source: 'loc', ref: '98518516', width: 590, height: 763, traits: { type: 1, color: 0, backdrop: 0, scale: 1 } },
  { id: 'r-u-r', kind: 'poster', name: 'R.U.R.', by: 'Federal Art Project, 1936–1939', source: 'loc', ref: '96524672', width: 544, height: 858, traits: { type: 1, color: 1, tone: 1, backdrop: 0 } },
  { id: 'foreign-trade-zone-no-1', kind: 'poster', name: 'Foreign Trade Zone No. 1', by: 'Martin Weitzman, 1937–1939', source: 'loc', ref: '98518526', width: 484, height: 619, traits: { type: 1 } },
  { id: 'see-america-peaks', kind: 'poster', name: 'See America: Peaks', by: 'Martin Weitzman, 1936–1939', source: 'loc', ref: '96503136', width: 775, height: 986, traits: { type: 1, color: 0, tone: 1, scale: 1 } },
  { id: 'milk-for-health', kind: 'poster', name: 'Milk for Health', by: 'Federal Art Project, 1940', source: 'loc', ref: '98518818', width: 418, height: 620, traits: { type: 1, density: 1, color: 0 } },
  { id: 'airplane-mechanics-course', kind: 'poster', name: 'Airplane Mechanics Course', by: 'Blanche L. Anish, 1937', source: 'loc', ref: '98518828', width: 488, height: 622, traits: { color: 0, backdrop: 1 } },
  { id: 'spare-our-trees', kind: 'poster', name: 'Spare Our Trees', by: 'Stanley Thomas Clough, 1938', source: 'loc', ref: '98517129', width: 629, height: 987, traits: { type: 1, density: 0, color: 0, tone: 0, backdrop: 0, scale: 1 } },
  { id: 'let-them-grow', kind: 'poster', name: 'Let Them Grow', by: 'Stanley Thomas Clough, 1938', source: 'loc', ref: '98517179', width: 627, height: 987, traits: { density: 0, color: 1, tone: 1, backdrop: 0 } },
  { id: 'no-more-peace', kind: 'poster', name: 'No More Peace', by: 'Federal Art Project, 1937', source: 'loc', ref: '98517154', width: 409, height: 640, traits: { type: 1, backdrop: 0 } },
  { id: 'industrial-arts', kind: 'poster', name: 'Industrial Arts', by: 'Peter Radin, 1937', source: 'loc', ref: '98518961', width: 477, height: 615, traits: { type: 1, tone: 0, backdrop: 0 } },
  { id: 'mathematics', kind: 'poster', name: 'Mathematics', by: 'Peter Radin, 1937', source: 'loc', ref: '98518964', width: 488, height: 630, traits: { type: 1, tone: 1 } },
  { id: 'port-of-philadelphia', kind: 'poster', name: 'Port of Philadelphia', by: 'Robert Muchley, 1936', source: 'loc', ref: '98518510', width: 513, height: 640, traits: { type: 1, color: 0 } },
  { id: 'visit-the-aquarium', kind: 'poster', name: 'Visit the Aquarium', by: 'Robert Muchley, 1936–1937', source: 'loc', ref: '95514347', width: 789, height: 975, traits: { type: 1, color: 0 } },
  { id: 'safety-comes-first', kind: 'poster', name: 'Safety Comes First', by: 'Allan Nase, 1936–1937', source: 'loc', ref: '98518422', width: 497, height: 640, traits: { type: 1, color: 0, tone: 1, scale: 0 } },
  { id: 'visit-the-zoo', kind: 'poster', name: 'Visit the Zoo', by: 'Federal Art Project, 1936–1937', source: 'loc', ref: '94502738', width: 772, height: 1000, traits: { type: 1, color: 1, backdrop: 1 } },
  { id: 'art-center-exhibit', kind: 'poster', name: 'Art Center Exhibit', by: 'Federal Art Project, 1936–1939', source: 'loc', ref: '98517443', width: 394, height: 622, traits: { type: 1, color: 1, backdrop: 0 } },
  { id: 'time-cooperative', kind: 'poster', name: 'Time Cooperative', by: 'Adolf Hohenstein, 1899', source: 'artic', ref: '17079', width: 770, height: 1000, traits: { color: 1 } },
  { id: 'zodiaque', kind: 'poster', name: 'Zodiaque', by: 'Alphonse Mucha, 1896–97', source: 'artic', ref: '111986', width: 745, height: 1000, traits: { density: 1 } },
  { id: 'die-brucke', kind: 'poster', name: 'Die Brücke', by: 'Ernst Ludwig Kirchner, 1907', source: 'artic', ref: '29979', width: 721, height: 1000, traits: { type: 1, color: 1, backdrop: 0, scale: 1 } },
  { id: 'bocklin-jubilee-exhibition', kind: 'poster', name: 'Böcklin Jubilee Exhibition', by: 'Hans Lendorff, 1897', source: 'artic', ref: '203796', width: 615, height: 1000, traits: { density: 1, tone: 1 } },
  { id: 'the-chap-book', kind: 'poster', name: 'The Chap Book', by: 'Henri de Toulouse-Lautrec, 1895', source: 'artic', ref: '7631', width: 843, height: 575, traits: { color: 0, tone: 0 } },
  { id: 'yvette-guilbert', kind: 'cover', name: 'Yvette Guilbert', by: 'Henri de Toulouse-Lautrec, 1894', source: 'artic', ref: '7635', width: 843, height: 828, traits: { density: 0, color: 0, tone: 0, backdrop: 0 } },
  { id: 'the-photographer-sescau', kind: 'poster', name: 'The Photographer Sescau', by: 'Henri de Toulouse-Lautrec, 1896', source: 'artic', ref: '11136', width: 843, height: 652, traits: { type: 0, color: 1 } },
  { id: 'aristide-bruant', kind: 'poster', name: 'Aristide Bruant', by: 'Henri de Toulouse-Lautrec, 1893', source: 'artic', ref: '13598', width: 755, height: 1000, traits: { backdrop: 0 } },
  { id: 'the-passenger-in-cabin-54', kind: 'poster', name: 'The Passenger in Cabin 54', by: 'Henri de Toulouse-Lautrec, 1896', source: 'artic', ref: '27715', width: 745, height: 1000, traits: { density: 0, color: 0, tone: 0 } },
  { id: 'confetti', kind: 'poster', name: 'Confetti', by: 'Henri de Toulouse-Lautrec, 1894', source: 'artic', ref: '35853', width: 779, height: 1000, traits: { color: 0, tone: 0 } },
  { id: 'may-milton', kind: 'poster', name: 'May Milton', by: 'Henri de Toulouse-Lautrec, 1895', source: 'artic', ref: '63622', width: 776, height: 1000, traits: { density: 0, backdrop: 0 } },
  { id: 'jane-avril', kind: 'poster', name: 'Jane Avril', by: 'Henri de Toulouse-Lautrec, 1899', source: 'artic', ref: '67181', width: 678, height: 1000, traits: { density: 0, backdrop: 0, scale: 1 } },
  { id: 'la-gitane', kind: 'poster', name: 'La Gitane', by: 'Henri de Toulouse-Lautrec, 1899', source: 'artic', ref: '72717', width: 687, height: 1000, traits: { type: 0, color: 0, backdrop: 0 } },
  { id: 'the-simpson-chain', kind: 'poster', name: 'The Simpson Chain', by: 'Henri de Toulouse-Lautrec, 1896', source: 'artic', ref: '180664', width: 843, height: 585, traits: { type: 0, color: 1 } },
  { id: 'letendard-francais', kind: 'poster', name: 'L’Étendard Français', by: 'Jules Chéret, 1891', source: 'artic', ref: '218854', width: 731, height: 1000, traits: { density: 1, color: 1, scale: 0 } },
  { id: 'palais-de-glace', kind: 'poster', name: 'Palais de Glace', by: 'Jules Chéret, 1891', source: 'artic', ref: '218856', width: 709, height: 1000, traits: { density: 1, color: 1, scale: 0 } },
  { id: 'la-nuit', kind: 'cover', name: 'La Nuit', by: 'Odilon Redon, 1886', source: 'artic', ref: '106591', width: 719, height: 1000, traits: { type: 0, density: 0, color: 0, tone: 0, backdrop: 0 } },
  { id: 'boldoot-eau-de-cologne', kind: 'poster', name: 'Boldoot Eau de Cologne', by: 'Privat-Livemont, about 1899', source: 'artic', ref: '16876', width: 556, height: 1000, traits: { density: 1, color: 0 } },
  { id: 'becane', kind: 'poster', name: 'Bécane', by: 'Édouard Vuillard, about 1894', source: 'artic', ref: '12181', width: 751, height: 1000, traits: { backdrop: 0 } },
  { id: 'gift-cover-with-carp', kind: 'textile', name: 'Gift cover with carp', by: 'Japan, 19th century', source: 'artic', ref: '183425', width: 583, height: 625, traits: { density: 0, color: 1 } },
  { id: 'gift-cover-with-rooster', kind: 'textile', name: 'Gift cover with rooster', by: 'Japan, 19th century', source: 'artic', ref: '183427', width: 616, height: 691, traits: { density: 0, color: 1 } },
  { id: 'cushion-cover', kind: 'textile', name: 'Cushion cover', by: '1701–1725', source: 'artic', ref: '37266', width: 843, height: 793, traits: { density: 1, color: 1 } },
  { id: 'cover', kind: 'textile', name: 'Cover', by: 'Late 16th or early 17th century', source: 'artic', ref: '193444', width: 824, height: 1000, traits: { density: 1, color: 0 } },
  { id: 'golden-pheasant-in-snow', kind: 'print', name: 'Golden Pheasant in Snow', by: 'Utagawa Hiroshige, about 1840', source: 'artic', ref: '26219', width: 710, height: 1000, traits: { color: 0 } },
  { id: 'memoriam-website', kind: 'website', name: 'Memoriam', by: 'Automattic', source: 'wordpress', ref: 'memoriam', width: 1000, height: 750, traits: { type: 0, density: 0, color: 0, tone: 0, backdrop: 0, scale: 0 } },
  { id: 'hvacool-website', kind: 'website', name: 'HVACool', by: 'Automattic', source: 'wordpress', ref: 'hvacool', width: 1000, height: 750, traits: { type: 1, density: 1, color: 1, shape: 1, backdrop: 0 } },
  { id: 'stijl-website', kind: 'website', name: 'Stijl', by: 'Automattic', source: 'wordpress', ref: 'stijl', width: 1000, height: 750, traits: { type: 1, density: 1, color: 1, tone: 0, shape: 0, backdrop: 0 } },
  { id: 'substrata-website', kind: 'website', name: 'Substrata', by: 'Automattic', source: 'wordpress', ref: 'substrata', width: 1000, height: 750, traits: { type: 0, density: 0, tone: 1, shape: 0, scale: 1 } },
  { id: 'sankofa-website', kind: 'website', name: 'Sankofa', by: 'Automattic', source: 'wordpress', ref: 'sankofa', width: 1000, height: 750, traits: { type: 1, color: 1, shape: 0, backdrop: 0, scale: 0 } },
  { id: 'psychedeli-website', kind: 'website', name: 'Psychedeli', by: 'Automattic', source: 'wordpress', ref: 'psychedeli', width: 1000, height: 750, traits: { density: 1, color: 1, shape: 0, backdrop: 0 } },
  { id: 'professio-website', kind: 'website', name: 'Professio', by: 'Automattic', source: 'wordpress', ref: 'professio', width: 1000, height: 750, traits: { type: 0, tone: 0, shape: 0 } },
  { id: 'fictionary-website', kind: 'website', name: 'Fictionary', by: 'Automattic', source: 'wordpress', ref: 'fictionary', width: 1000, height: 750, traits: { type: 0, density: 0, tone: 0, backdrop: 0, scale: 0 } },
  { id: 'colorloops-website', kind: 'website', name: 'Colorloops', by: 'Automattic', source: 'wordpress', ref: 'colorloops', width: 1000, height: 750, traits: { type: 1, density: 1, tone: 1, scale: 1 } },
  { id: 'azur-website', kind: 'website', name: 'Azur', by: 'Automattic', source: 'wordpress', ref: 'azur', width: 1000, height: 750, traits: { type: 1, density: 0, tone: 0, backdrop: 0, scale: 0 } },
  { id: 'massimo-website', kind: 'website', name: 'Massimo', by: 'Automattic', source: 'wordpress', ref: 'massimo', width: 1000, height: 750, traits: { type: 1, density: 1, tone: 0, shape: 0, backdrop: 0 } },
  { id: 'promoter-website', kind: 'website', name: 'Promoter', by: 'Automattic', source: 'wordpress', ref: 'promoter', width: 1000, height: 750, traits: { type: 0, density: 1, color: 1, shape: 0, scale: 1 } },
  { id: 'kiosko-website', kind: 'website', name: 'Kiosko', by: 'Automattic', source: 'wordpress', ref: 'kiosko', width: 1000, height: 750, traits: { type: 1, density: 1, color: 0, tone: 0, shape: 0, backdrop: 0, scale: 1 } },
  { id: 'partygurl-website', kind: 'website', name: 'Partygurl', by: 'Automattic', source: 'wordpress', ref: 'partygurl', width: 1000, height: 750, traits: { type: 1, density: 0, color: 1, backdrop: 0, scale: 0 } },
  { id: 'olympique-website', kind: 'website', name: 'Olympique', by: 'Automattic', source: 'wordpress', ref: 'olympique', width: 1000, height: 750, traits: { type: 1, density: 1, tone: 0, shape: 0, backdrop: 0, scale: 0 } },
  { id: 'mymenu-website', kind: 'website', name: 'MyMenu', by: 'Automattic', source: 'wordpress', ref: 'mymenu', width: 1000, height: 750, traits: { density: 1, color: 0, tone: 0, shape: 0, backdrop: 0, scale: 1 } },
  { id: 'otis-website', kind: 'website', name: 'Otis', by: 'Automattic', source: 'wordpress', ref: 'otis', width: 1000, height: 750, traits: { type: 1, density: 0, color: 0, tone: 1, backdrop: 0, scale: 0 } },
  { id: 'lativ-website', kind: 'website', name: 'Lativ', by: 'Automattic', source: 'wordpress', ref: 'lativ', width: 1000, height: 750, traits: { type: 1, density: 0, tone: 0, shape: 1, backdrop: 1 } },
  { id: 'feelingood-website', kind: 'website', name: "Feelin'Good", by: 'Automattic', source: 'wordpress', ref: 'feelingood', width: 1000, height: 750, traits: { color: 1, backdrop: 1 } },
  { id: 'didone-website', kind: 'website', name: 'Didone', by: 'Automattic', source: 'wordpress', ref: 'didone', width: 1000, height: 750, traits: { type: 0, backdrop: 0, scale: 0 } },
  { id: 'luminance-website', kind: 'website', name: 'Luminance', by: 'Automattic', source: 'wordpress', ref: 'luminance', width: 1000, height: 750, traits: { type: 0, density: 1, color: 0, tone: 0, backdrop: 0 } },
  { id: 'paimio-website', kind: 'website', name: 'Paimio', by: 'Automattic', source: 'wordpress', ref: 'paimio', width: 1000, height: 750, traits: { type: 1, density: 0, color: 0, tone: 0, shape: 0, backdrop: 0, scale: 1 } },
  { id: 'rainfall-website', kind: 'website', name: 'Rainfall', by: 'Automattic', source: 'wordpress', ref: 'rainfall', width: 1000, height: 750, traits: { type: 1, density: 0, color: 1, shape: 0, backdrop: 0 } },
  { id: 'disco-website', kind: 'website', name: 'Disco', by: 'Automattic', source: 'wordpress', ref: 'disco', width: 1000, height: 750, traits: { density: 1, color: 1, tone: 0, shape: 1, backdrop: 0, scale: 1 } },
  { id: 'vivre-website', kind: 'website', name: 'Vivre', by: 'Automattic', source: 'wordpress', ref: 'vivre', width: 1000, height: 750, traits: { type: 1, color: 0, tone: 0, backdrop: 0, scale: 0 } },
  { id: 'blue-note-website', kind: 'website', name: 'Blue Note', by: 'WordPress.org', source: 'wordpress', ref: 'blue-note', width: 1000, height: 750, traits: { type: 0, tone: 0, backdrop: 0, scale: 0 } },
  { id: 'tt1-blocks-website', kind: 'website', name: 'TT1 Blocks', by: 'WordPress.org', source: 'wordpress', ref: 'tt1-blocks', width: 1000, height: 750, traits: { type: 1, density: 0, color: 0, tone: 0, shape: 0, backdrop: 0 } },
  { id: 'bubblewink-website', kind: 'website', name: 'Bubblewink', by: 'Digital4design', source: 'wordpress', ref: 'bubblewink', width: 1000, height: 750, traits: { type: 1, tone: 0, shape: 1, backdrop: 0 } },
  { id: 'lumafolio-website', kind: 'website', name: 'Lumafolio', by: 'Nepolean Bonapart', source: 'wordpress', ref: 'lumafolio', width: 1000, height: 750, traits: { type: 0, density: 0, color: 0, tone: 0 } },
  { id: 'halidora-website', kind: 'website', name: 'Halidora', by: 'Muhammad Mujahid Sarfraz', source: 'wordpress', ref: 'halidora', width: 1000, height: 750, traits: { type: 0, density: 0, color: 0, tone: 1, shape: 0, backdrop: 1 } },
  { id: 'codespress-website', kind: 'website', name: 'CodesPress', by: 'Nazmul Hawlader', source: 'wordpress', ref: 'codespress', width: 1000, height: 750, traits: { type: 1, tone: 1, shape: 1, backdrop: 1 } },
  { id: 'foa-cleaner-website', kind: 'website', name: 'FoA Cleaner', by: 'Ivan Diuldia', source: 'wordpress', ref: 'foa-cleaner', width: 1000, height: 750, traits: { type: 1, density: 0, color: 0, tone: 0, backdrop: 0, scale: 0 } },
  { id: 'contents-may-differ-website', kind: 'website', name: 'Contents May Differ', by: 'Bain Design', source: 'wordpress', ref: 'contents-may-differ', width: 1000, height: 750, traits: { type: 1, color: 1, shape: 0, backdrop: 0, scale: 0 } },
  { id: 'velours-website', kind: 'website', name: 'Velours', by: 'Thomas Lloancy', source: 'wordpress', ref: 'velours', width: 1000, height: 750, traits: { type: 0, color: 0, tone: 0, shape: 1, backdrop: 1 } },
  { id: 'ws-atelier-website', kind: 'website', name: 'WS Atelier', by: 'WooSkins', source: 'wordpress', ref: 'ws-atelier', width: 1000, height: 750, traits: { type: 0, color: 0, tone: 0, shape: 1, backdrop: 0 } },
  { id: 'tns-explorer-website', kind: 'website', name: 'TNS Explorer', by: 'TravelNetSoft', source: 'wordpress', ref: 'tns-explorer', width: 1000, height: 750, traits: { type: 0, backdrop: 1 } },
  { id: 'pitchside-website', kind: 'website', name: 'Pitchside', by: 'Rochak Dhakal', source: 'wordpress', ref: 'pitchside', width: 1000, height: 750, traits: { type: 1, density: 1, tone: 0, backdrop: 0, scale: 0 } },
  { id: 'tove-website', kind: 'website', name: 'Tove', by: 'Anders Norén', source: 'wordpress', ref: 'tove', width: 1000, height: 750, traits: { type: 1, tone: 0, backdrop: 0 } },
  { id: 'breezy-weather-app', kind: 'app', name: 'Breezy Weather', by: 'Breezy Weather contributors', source: 'fdroid', ref: 'org.breezyweather', width: 562, height: 1000, traits: { type: 1, color: 1, shape: 1, backdrop: 1 } },
  { id: 'breezy-weather-at-night-app', kind: 'app', name: 'Breezy Weather at night', by: 'Breezy Weather contributors', source: 'fdroid', ref: 'org.breezyweather', width: 562, height: 1000, traits: { type: 1, color: 0, tone: 1, shape: 1 } },
  { id: 'calculator-you-app', kind: 'app', name: 'Calculator You', by: 'Marktka', source: 'fdroid', ref: 'com.marktka.calculatorYou', width: 562, height: 1000, traits: { type: 1, tone: 0, shape: 1 } },
  { id: 'clock-you-app', kind: 'app', name: 'Clock You', by: 'You Apps', source: 'fdroid', ref: 'com.bnyro.clock', width: 451, height: 1000, traits: { type: 1, density: 0, color: 0, tone: 1, shape: 1, scale: 1 } },
  { id: 'gramophone-app', kind: 'app', name: 'Gramophone', by: 'Akane Foundation contributors', source: 'fdroid', ref: 'org.akanework.gramophone', width: 500, height: 1000, traits: { density: 0, color: 0, tone: 0, shape: 1, scale: 1 } },
  { id: 'kanji-dojo-app', kind: 'app', name: 'Kanji Dojo', by: 'Yaroslav Shuliak', source: 'fdroid', ref: 'ua.syt0r.kanji.fdroid', width: 474, height: 1000, traits: { color: 0, tone: 0, shape: 1 } },
  { id: 'kitchenowl-app', kind: 'app', name: 'KitchenOwl', by: 'Tom Bursch', source: 'fdroid', ref: 'com.tombursch.kitchenowl', width: 562, height: 1000, traits: { type: 1, tone: 0, shape: 1 } },
  { id: 'loop-habit-tracker-app', kind: 'app', name: 'Loop Habit Tracker', by: 'Alinson Xavier', source: 'fdroid', ref: 'org.isoron.uhabits', width: 562, height: 1000, traits: { density: 1, tone: 0, shape: 0, scale: 1 } },
  { id: 'morphcook-app', kind: 'app', name: 'MorphCook', by: 'Cedric Mössner', source: 'fdroid', ref: 'de.themorpheus.morphcook', width: 450, height: 1000, traits: { type: 0, color: 0, tone: 0 } },
  { id: 'pappus-travel-planner-app', kind: 'app', name: 'Pappus Travel Planner', by: 'Calyptra Software', source: 'fdroid', ref: 'dev.calyptra.pappus', width: 450, height: 1000, traits: { density: 1, tone: 0, shape: 1, scale: 1 } },
  { id: 'sudoku-app', kind: 'app', name: 'Sudoku', by: 'Aliaksandr Zakharenka', source: 'fdroid', ref: 'me.zakharenka.sudoku', width: 562, height: 1000, traits: { density: 1, color: 0, tone: 0 } },
]

const byId = new Map(photos.map((photo) => [photo.id, photo]))
export const photoById = (id: string) => byId.get(id)
export const photoSrc = (id: string) => '/gut/' + id + '.webp'
export const photoCredit = ({ kind, by }: Photo) => kinds[kind] + ': ' + by
export const photoSource = ({ source, ref }: Photo) => ({
  name: sources[source][0],
  url: sources[source][1] + ref + '/',
})

const isScreen = ({ kind }: Photo) => kind === 'website' || kind === 'app'
const pick = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)]
const conflicts = ({ traits: a }: Photo, { traits: b }: Photo) =>
  axisKeys.filter((key) => key in a && key in b && a[key] !== b[key]).length

// Two unseen images of the same sort with opposite sides of one trait, or null when too few are
// left. The second differs from the first in as few other traits as possible.
export function photoPair(axis: Axis, seen: string[]): [Photo, Photo] | null {
  const fresh = photos.filter(({ id, traits }) => traits[axis] !== undefined && !seen.includes(id))
  const opposites = (photo: Photo) =>
    fresh.filter(
      (other) => isScreen(other) === isScreen(photo) && other.traits[axis] !== photo.traits[axis],
    )
  const first = pick(fresh.filter((photo) => opposites(photo).length))
  if (!first) return null
  const others = opposites(first)
  const fewest = Math.min(...others.map((other) => conflicts(first, other)))
  const second = pick(others.filter((other) => conflicts(first, other) === fewest))
  return Math.random() < 0.5 ? [first, second] : [second, first]
}
