import { useSyncExternalStore } from 'react'
import { api } from './client'
import type { Settings } from '@/lib/directions'
import {
  mergeChanges,
  noChanges,
  readSession,
  startSession,
  type GutSession,
} from '@/lib/gut-session'
import type { GutChanges } from '@/lib/gut-check'

// The round lives outside the window, so closing it never interrupts a save.
type Entry = { session: GutSession; sending: GutChanges; stored: boolean }
const entries = new Map<string, Entry>()
const listeners = new Set<() => void>()
const saves = new Map<string, Promise<void>>()

function read(key: string): Entry {
  const known = entries.get(key)
  if (known) return known
  let session: GutSession | null = null
  try {
    session = readSession(JSON.parse(localStorage.getItem(key) ?? 'null'))
  } catch {
    /* Start fresh when browser storage is unavailable. */
  }
  const entry = { session: session ?? startSession(), sending: noChanges(), stored: true }
  entries.set(key, entry)
  return entry
}
function write(key: string, next: Partial<Entry>) {
  const entry = { ...read(key), ...next }
  try {
    localStorage.setItem(key, JSON.stringify(entry.session))
    entry.stored = true
  } catch {
    entry.stored = false
  }
  entries.set(key, entry)
  listeners.forEach((listener) => listener())
}
export function setSession(key: string, session: GutSession) {
  write(key, { session })
}
export function useGutEntry(key: string) {
  const get = () => read(key)
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    get,
    get,
  )
}
export const unsavedChanges = ({ session, sending }: Entry) =>
  mergeChanges(session.unsaved, sending)

export async function saveChanges(key: string, save: (settings: Settings) => void) {
  await saves.get(key)?.catch(() => {})
  const { session } = read(key)
  const sending = session.unsaved
  if (!sending.count && !Object.keys(sending.scores).length) return
  write(key, { session: { ...session, unsaved: noChanges() }, sending })
  const task = (async () => {
    try {
      const settings: Settings = await api({ action: 'gut-add', changes: sending })
      write(key, { sending: noChanges() })
      save(settings)
    } catch (error) {
      const { session } = read(key)
      write(key, {
        session: { ...session, unsaved: mergeChanges(session.unsaved, sending) },
        sending: noChanges(),
      })
      throw error
    } finally {
      saves.delete(key)
    }
  })()
  saves.set(key, task)
  return task
}
