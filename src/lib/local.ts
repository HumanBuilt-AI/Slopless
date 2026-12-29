import { localHistory, appendHistory } from './history-local'
import { issuePass } from './finished'
import { issueFileCheck, openCapture } from './file-check-pass'
import { summarize, type SavedBrief } from './briefs'
import { conflict, settingsSchema } from './directions'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import palettes from './example-colors.json'
import { examples } from './examples'
import { Problem, type Library, type Reference } from './model'
import { demoImage, digest, secret, type Ticket, type Store } from './store'

const dbs = new Map<string, DatabaseSync>()
function database(folder: string) {
  const existing = dbs.get(folder)
  if (existing) return existing
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(resolve(folder, 'library.sqlite'))
  db.exec(`PRAGMA busy_timeout=3000;
 PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS creative_history(id TEXT PRIMARY KEY, project TEXT, task TEXT, created INTEGER, phase TEXT, winner INTEGER, brief TEXT, events TEXT DEFAULT '[]', choice TEXT, version INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS creative_art(id TEXT REFERENCES creative_history(id) ON DELETE CASCADE, attempt INTEGER, data TEXT NOT NULL, PRIMARY KEY(id,attempt));
 CREATE TABLE IF NOT EXISTS settings(name TEXT PRIMARY KEY, value TEXT);
 CREATE TABLE IF NOT EXISTS projects(name TEXT COLLATE NOCASE PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS refs(id TEXT PRIMARY KEY,meta TEXT, image BLOB);
 CREATE TABLE IF NOT EXISTS briefs(id TEXT PRIMARY KEY,json TEXT);
 CREATE TABLE IF NOT EXISTS creative_loop(id INTEGER PRIMARY KEY CHECK(id=1), revision TEXT NOT NULL, state TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS tickets(hash TEXT PRIMARY KEY,json TEXT, expires INTEGER);
 BEGIN IMMEDIATE;`)
  try {
    if (!db.prepare("SELECT 1 FROM settings WHERE name='introduced'").get()) {
      const first = examples()
      first.projects.forEach((p) => db.prepare('INSERT INTO projects VALUES(?)').run(p))
      first.references.forEach((r) =>
        db.prepare('INSERT INTO refs(id,meta) VALUES(?,?)').run(r.id, JSON.stringify(r)),
      )
      db.exec("INSERT INTO settings VALUES('introduced','yes')")
    }
    db.exec("INSERT OR IGNORE INTO settings VALUES('setup_scope', lower(hex(randomblob(16))))")
    if (!db.prepare("SELECT 1 FROM pragma_table_info('refs') WHERE name='clip'").get())
      db.exec('ALTER TABLE refs ADD COLUMN clip BLOB')
    if (!db.prepare("SELECT 1 FROM pragma_table_info('refs') WHERE name='original'").get())
      db.exec('ALTER TABLE refs ADD COLUMN original BLOB')
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    db.close()
    throw error
  }
  dbs.set(folder, db)
  return db
}

const defaultFolder = () => process.env.SLOPLESS_DATA_DIR || '.local/data'
// The MCP process and the app sign and check with the same key, so it lives in the database.
export function finishedKey(folder = defaultFolder()) {
  const db = database(folder)
  db.prepare("INSERT OR IGNORE INTO settings VALUES('finished_key',?)").run(secret())
  return String(db.prepare("SELECT value FROM settings WHERE name='finished_key'").get()!.value)
}

export function localStore(folder = defaultFolder(), token?: string): Store {
  const db = database(folder)
  const hasKey = () => db.prepare("SELECT value FROM settings WHERE name='mcp'").get()?.value
  if (token !== undefined && (!token || digest(token) !== hasKey()))
    throw new Problem(401, 'Connect an MCP key in Slopless.')
  return {
    kind: 'local',
    generationOwner: 'local',
    history: localHistory(db),
    finishedPass: (piece) => issuePass('local', piece, finishedKey(folder)),
    fileCheckPass: (request) => issueFileCheck(request, finishedKey(folder)),
    readCapture: (code) => openCapture(code, finishedKey(folder)),
    loops: {
      async current() {
        const row = db.prepare('SELECT revision,state FROM creative_loop WHERE id=1').get()
        return row ? { revision: String(row.revision), state: JSON.parse(String(row.state)) } : null
      },
      async swap(expected, revision, state, history) {
        db.exec('BEGIN IMMEDIATE')
        try {
          const body = JSON.stringify(state)
          const change =
            expected === null
              ? db.prepare('INSERT OR IGNORE INTO creative_loop VALUES(1,?,?)').run(revision, body)
              : db
                  .prepare('UPDATE creative_loop SET revision=?,state=? WHERE id=1 AND revision=?')
                  .run(revision, body, expected)
          if (change.changes === 1 && history) appendHistory(db, history)
          db.exec('COMMIT')
          return change.changes === 1
        } catch (err) {
          db.exec('ROLLBACK')
          throw err
        }
      },
    },
    setupScope:
      'local-' + db.prepare("SELECT value FROM settings WHERE name='setup_scope'").get()!.value,
    async list(): Promise<Library> {
      return {
        projects: db
          .prepare('SELECT name FROM projects ORDER BY rowid')
          .all()
          .map((x) => String(x.name)),
        references: db
          .prepare("SELECT meta FROM refs ORDER BY json_extract(meta,'$.created') DESC")
          .all()
          .map((x) => {
            const ref = JSON.parse(String(x.meta)) as Reference
            if (ref.example) ref.colors = palettes[ref.example as keyof typeof palettes] || []
            return ref
          }),
      }
    },
    async settings() {
      const row = db.prepare("SELECT value FROM settings WHERE name='directions'").get()
      return row ? JSON.parse(String(row.value)) : null
    },
    async saveSettings(settings) {
      const encoded = JSON.stringify(settings)
      const result =
        settings.revision === 1
          ? db.prepare("INSERT OR IGNORE INTO settings VALUES('directions',?)").run(encoded)
          : db
              .prepare(
                "UPDATE settings SET value=? WHERE name='directions' AND json_extract(value,'$.revision')=?",
              )
              .run(encoded, settings.revision - 1)
      if (!result.changes) throw conflict()
    },
    async addProject(name) {
      if (!db.prepare('INSERT OR IGNORE INTO projects VALUES(?)').run(name).changes)
        throw new Problem(409, 'Project already exists.')
    },
    async changeProject(project, rename, moveTo, { keep, confirmedIds } = {}) {
      db.exec('BEGIN IMMEDIATE')
      try {
        const exists = db.prepare('SELECT 1 FROM projects WHERE name=? COLLATE BINARY')
        if (keep && moveTo) db.prepare('INSERT OR IGNORE INTO projects VALUES(?)').run(moveTo)
        if (!exists.get(project) || (moveTo && (!exists.get(moveTo) || moveTo === project)))
          throw conflict()
        if (rename) {
          if (
            !db.prepare('UPDATE OR IGNORE projects SET name=? WHERE name=?').run(rename, project)
              .changes
          )
            throw new Problem(409, 'That project already exists.')
          db.prepare(
            "UPDATE tickets SET json=json_set(json,'$.project',?) WHERE json_extract(json,'$.project')=?",
          ).run(rename, project)
        } else {
          if (confirmedIds) {
            const actual = db
              .prepare("SELECT id FROM refs WHERE json_extract(meta,'$.project')=?")
              .all(project)
            const allowed = new Set(confirmedIds)
            if (
              actual.length !== confirmedIds.length ||
              actual.some((r) => !allowed.has(String(r.id)))
            )
              throw new Problem(409, 'References changed. Reload to review them before deleting.')
            db.prepare("DELETE FROM refs WHERE json_extract(meta,'$.project')=?").run(project)
          }
          if (
            !moveTo &&
            db.prepare("SELECT 1 FROM refs WHERE json_extract(meta,'$.project')=?").get(project)
          )
            throw new Problem(409, 'Choose where to move the references first.')
          db.prepare("DELETE FROM tickets WHERE json_extract(json,'$.project')=?").run(project)
          if (!moveTo)
            db.prepare("DELETE FROM briefs WHERE json_extract(json,'$.project')=?").run(project)
          db.prepare('DELETE FROM projects WHERE name=?').run(project)
        }
        if (rename || moveTo) {
          db.prepare(
            "UPDATE refs SET meta=json_set(meta,'$.project',?) WHERE json_extract(meta,'$.project')=?",
          ).run(rename || moveTo, project)
          db.prepare(
            "UPDATE briefs SET json=json_set(json,'$.project',?) WHERE json_extract(json,'$.project')=?",
          ).run(rename || moveTo, project)
        }
        const row = db.prepare("SELECT value FROM settings WHERE name='directions'").get()
        if (row) {
          const settings = settingsSchema.parse(JSON.parse(String(row.value)))
          settings.assignments = settings.assignments.flatMap((a) =>
            a.project !== project ? [a] : rename ? [{ ...a, project: rename }] : [],
          )
          settings.revision++
          db.prepare("UPDATE settings SET value=? WHERE name='directions'").run(
            JSON.stringify(settings),
          )
        }
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
    async create(r, data, clip, original) {
      if (
        !db
          .prepare(
            'INSERT INTO refs(id,meta,image,clip,original) SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM projects WHERE name=? COLLATE BINARY)',
          )
          .run(r.id, JSON.stringify(r), data, clip ?? null, original ?? null, r.project).changes
      )
        throw conflict()
    },
    async update(r) {
      if (
        !db
          .prepare(
            'UPDATE refs SET meta=? WHERE id=? AND EXISTS (SELECT 1 FROM projects WHERE name=? COLLATE BINARY)',
          )
          .run(JSON.stringify(r), r.id, r.project).changes
      )
        throw new Problem(404, 'Reference no longer exists.')
    },
    async remove(r) {
      db.prepare('DELETE FROM refs WHERE id=?').run(r.id)
    },
    async original(r) {
      const bytes = db
        .prepare("SELECT original FROM refs WHERE id=? AND json_extract(meta,'$.project')=?")
        .get(r.id, r.project)?.original
      if (!(bytes instanceof Uint8Array)) throw new Problem(404, 'Original unavailable.')
      return Buffer.from(bytes)
    },
    async image(r) {
      if (r.example) return demoImage(r.example)
      const bytes = db.prepare('SELECT image FROM refs WHERE id=?').get(r.id)?.image
      if (!(bytes instanceof Uint8Array)) throw new Problem(404, 'Image unavailable.')
      return Buffer.from(bytes)
    },
    async briefs() {
      return db
        .prepare("SELECT json FROM briefs ORDER BY json_extract(json,'$.created') DESC")
        .all()
        .map((row) => summarize(JSON.parse(String(row.json))))
    },
    async brief(id) {
      const row = db.prepare('SELECT json FROM briefs WHERE id=?').get(id)
      if (!row) throw new Problem(404, 'This brief no longer exists.')
      return JSON.parse(String(row.json)) as SavedBrief
    },
    async saveBrief(brief) {
      const row = db
        .prepare(
          `INSERT INTO briefs SELECT ?,? WHERE EXISTS (SELECT 1 FROM projects WHERE name=? COLLATE BINARY)
 ON CONFLICT(id) DO UPDATE SET json=json_set(excluded.json,'$.created',json_extract(briefs.json,'$.created'))
 RETURNING json`,
        )
        .get(
          brief.id,
          JSON.stringify({ ...brief, created: new Date().toISOString() }),
          brief.project,
        )
      if (!row) throw conflict()
      return JSON.parse(String(row.json)) as SavedBrief
    },
    async renameBrief(id, title) {
      if (
        !db.prepare("UPDATE briefs SET json=json_set(json,'$.title',?) WHERE id=?").run(title, id)
          .changes
      )
        throw new Problem(404, 'This brief no longer exists.')
    },
    async removeBrief(id) {
      db.prepare('DELETE FROM briefs WHERE id=?').run(id)
    },
    async clip(r) {
      const bytes = db.prepare('SELECT clip FROM refs WHERE id=?').get(r.id)?.clip
      if (!(bytes instanceof Uint8Array)) throw new Problem(404, 'Video unavailable.')
      return Buffer.from(bytes)
    },
    async issue(hash, data) {
      db.prepare('DELETE FROM tickets WHERE expires<=?').run(Date.now())
      db.prepare('INSERT INTO tickets VALUES(?,?,?)').run(hash, JSON.stringify(data), data.expires)
    },
    async lookup(hash, consume) {
      const item = db
        .prepare(
          consume
            ? 'DELETE FROM tickets WHERE hash=? RETURNING json'
            : 'SELECT json FROM tickets WHERE hash=?',
        )
        .get(hash)
      return item ? (JSON.parse(String(item.json)) as Ticket) : null
    },
    clearExamples() {
      db.exec('BEGIN IMMEDIATE')
      try {
        db.exec("DELETE FROM refs WHERE id LIKE 'example-%'")
        const prune = db.prepare(
          "DELETE FROM projects WHERE name=? AND NOT EXISTS (SELECT 1 FROM refs WHERE json_extract(meta,'$.project')=projects.name) AND NOT EXISTS (SELECT 1 FROM briefs WHERE json_extract(json,'$.project')=projects.name) AND NOT EXISTS (SELECT 1 FROM tickets WHERE json_extract(json,'$.project')=projects.name AND expires>?)",
        )
        for (const name of examples().projects) prune.run(name, Date.now())
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
    key(change) {
      if (change === 'state') return Boolean(hasKey())
      db.exec("DELETE FROM tickets; DELETE FROM settings WHERE name='mcp'")
      if (change === 'revoke') return false
      const token = secret()
      db.prepare("INSERT INTO settings VALUES('mcp',?)").run(digest(token))
      return token
    },
  }
}
