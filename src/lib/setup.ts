import type { Reference } from './model'
import { resolveDirection, type Settings } from './directions'

export function setupProgress(references: Reference[], settings: Settings, previewed: boolean) {
  const personal = references.filter((r) => !r.example)
  const { direction } = resolveDirection(settings, '')
  const styled = Boolean(
    direction.prefer.trim() ||
    direction.avoid.trim() ||
    direction.decisions?.length ||
    direction.learned?.length ||
    direction.picks.length,
  )
  const steps = [personal.length > 0, styled, previewed]
  return {
    personal,
    direction,
    steps,
    count: steps.filter(Boolean).length,
    next: steps.indexOf(false),
  }
}
