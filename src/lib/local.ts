import { conflict } from './directions'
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
 CREATE TABLE IF NOT EXISTS settings(name TEXT PRIMARY KEY, value TEXT);
 CREATE TABLE IF NOT EXISTS projects(name TEXT COLLATE NOCASE PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS refs(id TEXT PRIMARY KEY,meta TEXT, image BLOB);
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
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    db.close()
    throw error
  }
  dbs.set(folder, db)
  return db
}

export function localStore(
  folder = process.env.SLOPLESS_DATA_DIR || '.local/data',
  token?: string,
): Store {
  const db = database(folder)
  const hasKey = () => db.prepare("SELECT value FROM settings WHERE name='mcp'").get()?.value
  if (token !== undefined && (!token || digest(token) !== hasKey()))
    throw new Problem(401, 'Connect an MCP key in Slopless.')
  return {
    kind: 'local',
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
    async create(r, data) {
      db.prepare('INSERT INTO refs VALUES(?,?,?)').run(r.id, JSON.stringify(r), data)
    },
    async update(r) {
      if (!db.prepare('UPDATE refs SET meta=? WHERE id=?').run(JSON.stringify(r), r.id).changes)
        throw new Problem(404, 'Reference no longer exists.')
    },
    async remove(r) {
      db.prepare('DELETE FROM refs WHERE id=?').run(r.id)
    },
    async image(r) {
      if (r.example) return demoImage(r.example)
      const bytes = db.prepare('SELECT image FROM refs WHERE id=?').get(r.id)?.image
      if (!(bytes instanceof Uint8Array)) throw new Problem(404, 'Image unavailable.')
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
          "DELETE FROM projects WHERE name=? AND NOT EXISTS (SELECT 1 FROM refs WHERE json_extract(meta,'$.project')=projects.name) AND NOT EXISTS (SELECT 1 FROM tickets WHERE json_extract(json,'$.project')=projects.name AND expires>?)",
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
