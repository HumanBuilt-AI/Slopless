import type { DatabaseSync } from 'node:sqlite'
import {
  pieceEvents,
  finishedPhase,
  withCover,
  type CreativeHistory,
  type HistorySummary,
  type HistoryUpdate,
} from './creative-history'

export function localHistory(db: DatabaseSync): CreativeHistory {
  return {
    async publish(input) {
      const source = input.portable?.studio?.source
      if (
        !source ||
        !db
          .prepare(
            'INSERT INTO briefs(id,json) SELECT ?,? FROM creative_history h JOIN creative_art a ON a.id=h.id JOIN projects p ON h.project=p.name WHERE h.id=? AND h.project=? AND a.attempt=?',
          )
          .run(
            input.id,
            JSON.stringify({ ...input, created: new Date().toISOString() }),
            source.id,
            input.project,
            source.attempt,
          ).changes
      )
        throw Error('Design source unavailable.')
    },
    async list(offset) {
      const rows = db
        .prepare(
          'SELECT id,project,task,created,phase,winner,choice,(SELECT MAX(attempt) FROM creative_art a WHERE a.id=h.id) last FROM creative_history h ORDER BY created DESC,id DESC LIMIT 21 OFFSET ?',
        )
        .all(offset) as unknown as (HistorySummary & {
        choice: string | null
        last: number | null
      })[]
      return rows.map(({ choice, last, ...s }) =>
        withCover(s, choice ? JSON.parse(choice) : null, last ?? undefined),
      )
    },
    async get(id) {
      const row = db.prepare('SELECT * FROM creative_history WHERE id=?').get(id)
      return row
        ? ({
            ...row,
            brief: JSON.parse(String(row.brief)),
            events: JSON.parse(String(row.events)),
            choice: row.choice ? JSON.parse(String(row.choice)) : null,
          } as unknown as NonNullable<Awaited<ReturnType<CreativeHistory['get']>>>)
        : null
    },
    async image(id, n) {
      const row = db.prepare('SELECT data FROM creative_art WHERE id=? AND attempt=?').get(id, n)
      return row ? String(row.data) : null
    },
    async update(id, version, choice) {
      return (
        (choice
          ? db
              .prepare(
                'UPDATE creative_history SET choice=?,version=version+1 WHERE id=? AND version=?',
              )
              .run(JSON.stringify(choice), id, version)
          : db.prepare('DELETE FROM creative_history WHERE id=? AND version=?').run(id, version)
        ).changes === 1
      )
    },
    async add(id, brief, image) {
      db.exec('BEGIN IMMEDIATE')
      try {
        const { changes } = db
          .prepare(
            'INSERT OR IGNORE INTO creative_history(id,project,task,created,brief,phase,events) VALUES(?,?,?,?,?,?,?)',
          )
          .run(
            id,
            brief.project,
            brief.task,
            brief.created,
            JSON.stringify(brief),
            finishedPhase,
            JSON.stringify(pieceEvents(brief)),
          )
        if (changes) db.prepare('INSERT INTO creative_art VALUES(?,1,?)').run(id, image)
        db.exec('COMMIT')
        return changes === 1
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
  }
}
export function appendHistory(db: DatabaseSync, h: HistoryUpdate) {
  if (h.start) {
    const s = h.start
    db.prepare(
      'INSERT INTO creative_history(id,project,task,created,brief,phase) VALUES(?,?,?,?,?,?)',
    ).run(h.id, s.project, s.task, s.created, JSON.stringify(s), h.phase)
    return
  }
  if (
    !db
      .prepare(
        "UPDATE creative_history SET phase=?,winner=?,events=CASE WHEN ? IS NULL THEN events ELSE json_insert(events,'$[#]',json(?)) END,version=version+1 WHERE id=?",
      )
      .run(h.phase, h.winner, h.event?.attempt ?? null, JSON.stringify(h.event ?? null), h.id)
      .changes
  )
    throw Error('Session missing.')
  if (h.event?.kind === 'image' && h.image)
    db.prepare('INSERT INTO creative_art VALUES(?,?,?)').run(h.id, h.event.attempt, h.image)
}
