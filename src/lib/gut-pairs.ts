import { z } from 'zod'
import { axes, tasks } from './gut-deck'
import { layouts } from './gut-layouts'

export type Axis = (typeof axes)[number][0]
export type Side = 0 | 1
// One matched pair: the same design drawn twice, with a single trait changed.
export type Pair = {
  family: number
  axis: Axis
  variant: number
  palette: number
  dark: boolean
  serif: boolean
  round: boolean
}
export const axisKeys = axes.map(([key]) => key)
const [, ...rest] = axisKeys
export const axisSchema = z.enum([axisKeys[0], ...rest])
export const pairSchema = z.strictObject({
  family: z
    .number()
    .int()
    .min(0)
    .max(tasks.length - 1),
  axis: axisSchema,
  variant: z.number().int().min(0).max(4),
  palette: z.number().int().min(0).max(23),
  dark: z.boolean(),
  serif: z.boolean(),
  round: z.boolean(),
})
// The second usability trait names a flaw, so it is never something to recommend.
export const usabilityAxes = axisKeys.slice(7)
export const pairTask = (pair: Pair) => tasks[pair.family]
export const pairKey = (pair: Pair) => JSON.stringify(Object.values(pair))

// These traits show clearly in every layout. The others need room or buttons to compare.
const everywhere: Axis[] = ['type', 'color', 'tone', 'backdrop', 'scale', 'typography']
export function familyAxes(family: number): Axis[] {
  const layout = layouts[family - 12]
  if (layout)
    return axisKeys.filter(
      (axis) =>
        layout.axes.includes(axis) || (everywhere.includes(axis) && !layout.hides?.includes(axis)),
    )
  const first = Math.floor(family / 2) + (family % 2) * 5
  const own = Array.from({ length: 5 }, (_, i) => axisKeys[(first + i) % axisKeys.length])
  return axisKeys.filter((axis) => own.includes(axis) || everywhere.includes(axis))
}
const pick = <T>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)]
// Deals tasks like a shuffled deck: one returns only after most of the others have been seen.
export function nextFamily(axis: Axis, recent: number[]) {
  const families = tasks.map((_, i) => i).filter((f) => familyAxes(f).includes(axis))
  const fresh = families.filter((f) => !recent.includes(f))
  if (fresh.length) return pick(fresh)
  return families.sort((a, b) => recent.lastIndexOf(a) - recent.lastIndexOf(b))[0]
}
export function randomPair(axis: Axis, recent: number[], last?: Pair): Pair {
  // Avoid the last palette, so neighbors never share their colors.
  const palettes = Array.from({ length: 24 }, (_, i) => i).filter((i) => i !== last?.palette)
  const pair = {
    family: nextFamily(axis, recent),
    axis,
    variant: Math.floor(Math.random() * 5),
    palette: pick(palettes),
    dark: Math.random() < 0.4,
    serif: Math.random() < 0.5,
    round: Math.random() < 0.5,
  }
  // Keep the unused flag for the tested trait fixed, so one pair has one identity.
  if (axis === 'tone') pair.dark = false
  if (axis === 'type') pair.serif = false
  if (axis === 'shape') pair.round = false
  return pair
}
