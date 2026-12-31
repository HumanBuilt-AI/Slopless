import { quotedCopy } from './brief'
import type { SavedBrief } from './briefs'
import { inventory, type Portable } from './portable'
import type { Library } from './model'
import type { Settings } from './directions'

// Older briefs have a task and ordered reference IDs, but no portable snapshot.
// Resolve only those IDs in the same project. Never rerun automatic selection.
export function studioBrief(
  saved: SavedBrief,
  library: Pick<Library, 'references'> & { settings: Settings },
): Portable {
  const { project, task, text, direction, images, portable } = saved
  if (portable?.project === project && portable.publication) return { ...portable, text }
  const matching = portable?.project === project ? portable : undefined
  const refs = new Map(
    library.references.filter((r) => r.project === project).map((r) => [r.id, r]),
  )
  const chosen = images.filter((i) => !i.preview)
  const known = chosen.flatMap((i) => {
    const ref = refs.get(i.id)
    return ref ? [{ ...ref, reason: 'Saved brief', focus: ref.purpose?.focus ?? [] }] : []
  })
  const assets =
    matching?.assets ??
    inventory(
      project,
      known,
      chosen.map((i) => i.id),
    )
  return {
    project,
    text,
    direction,
    assets,
    guidelines:
      matching?.guidelines ??
      library.settings.assignments.find((a) => a.project === project)?.guidelines ??
      '',
    warnings:
      matching?.warnings ??
      chosen
        .filter((i) => !refs.has(i.id))
        .map((i) => i.title + ' is no longer available in this project.'),
    publication: {
      task,
      copy: quotedCopy(task),
      medium: '',
      approach: '',
      checks: [],
      origin: 'Saved brief',
      prefer: '',
      avoid: '',
      decisions: [],
      preferences: '',
    },
  }
}
