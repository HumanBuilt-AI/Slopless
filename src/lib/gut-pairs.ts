import { z } from 'zod'
import { axes, tasks } from './gut-deck'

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
  palette: z.number().int().min(0).max(11),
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
  const first = Math.floor(family / 2) + (family % 2) * 5
  const own = Array.from({ length: 5 }, (_, i) => axisKeys[(first + i) % axisKeys.length])
  return axisKeys.filter((axis) => own.includes(axis) || everywhere.includes(axis))
}
const pick = <T>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)]
export function randomPair(axis: Axis, recentTasks: number[]): Pair {
  const families = tasks.map((_, i) => i).filter((f) => familyAxes(f).includes(axis))
  const fresh = families.filter((f) => !recentTasks.includes(f))
  const pair = {
    family: pick(fresh.length ? fresh : families),
    axis,
    variant: Math.floor(Math.random() * 5),
    palette: Math.floor(Math.random() * 12),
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
