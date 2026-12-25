// Traits compared in Gut Check. Earlier saved rounds refer to these cards by ID, so keep the order.
export const axes = [
  ['type', 'Serif headlines', 'Sans-serif headlines'],
  ['density', 'Generous spacing', 'Compact layouts'],
  ['color', 'Restrained palettes', 'Saturated palettes'],
  ['tone', 'Light backgrounds', 'Dark backgrounds'],
  ['shape', 'Square corners', 'Rounded panels'],
  ['backdrop', 'Flat backgrounds', 'Soft gradient backgrounds'],
  ['scale', 'Oversized headings', 'Understated headings'],
  ['labels', 'Descriptive action labels', 'Vague action labels'],
  ['typography', 'Consistent typography', 'Clashing fonts'],
  ['priority', 'One primary action', 'Competing calls to action'],
] as const

export const tasks = [
  'Art exhibition',
  'Book a flight',
  'Record shop',
  'Monthly spending',
  'Trail guide',
  'Coffee subscription',
  'Music player',
  'Course registration',
  'Weather forecast',
  'Event tickets',
  'Reading list',
  'Workout tracker',
  'Dinner recipe',
  'Magazine cover',
  'Shared calendar',
  'Group chat',
  'City map',
  'Furniture shop',
  'Restaurant menu',
  'Home for sale',
  'Focus timer',
  'Project board',
  'Long read',
  'Photo portfolio',
  'Pricing plans',
  'Travel journal',
  'Podcast episode',
  'History timeline',
  'Plant care',
  'Eyewear shop',
  'Match score',
  'Language lesson',
  'Fundraiser',
  'Book cover',
  'Hotel booking',
  'Sign in page',
  'Client invoice',
  'Game leaderboard',
  'Film festival',
  'Paint colors',
]
export type Card = {
  id: number
  task: string
  axis: (typeof axes)[number][0]
  trait: string
  usability: boolean
  partner: number
}
// The first twelve tasks made up the earlier fixed deck, which saved rounds still refer to.
export const deck: Card[] = tasks.slice(0, 12).flatMap((task, family) =>
  Array.from({ length: 10 }, (_, i) => {
    const id = family * 10 + i + 1
    const axis = (Math.floor(family / 2) + (family % 2) * 5 + Math.floor(i / 2)) % axes.length
    return {
      id,
      task,
      axis: axes[axis][0],
      trait: axes[axis][1 + (i % 2)],
      usability: axis >= 7,
      partner: i % 2 ? id - 1 : id + 1,
    }
  }),
)
