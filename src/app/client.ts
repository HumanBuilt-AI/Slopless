import type { Settings } from '@/lib/directions'
import { createClient } from '@supabase/supabase-js'
import type { Library, Reference } from '@/lib/model'
const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
export const cloud =
  url && key
    ? createClient(url, key, { auth: { detectSessionInUrl: false, flowType: 'pkce' } })
    : null
export const mcpLibrary = cloud ? 'hosted' : 'local'
export type State = Library & {
  gutPreview?: boolean
  setupScope?: string
  settings: Settings
  vision: boolean
  keyActive: boolean
}
export async function authHeaders(init?: HeadersInit) {
  const headers = new Headers(init)
  headers.set('X-Slopless', '1')
  if (cloud) {
    const { data } = await cloud.auth.getSession()
    if (data.session) headers.set('Authorization', 'Bearer ' + data.session.access_token)
  }
  return headers
}
export async function request(query = '', body?: unknown) {
  const headers = await authHeaders()
  if (body && !(body instanceof FormData)) headers.set('Content-Type', 'application/json')
  const res = await fetch('/api/library' + query, {
    cache: query.startsWith('?preview=') ? 'default' : 'no-store',
    headers,
    method: body ? 'POST' : 'GET',
    body: body instanceof FormData ? body : JSON.stringify(body),
  })
  if (!res.ok)
    throw Error((await res.json().catch(() => null))?.error || 'Request failed. Please try again.')
  return res
}
export async function referenceImage(item: Reference) {
  const res = item.example
    ? await fetch('/examples/' + item.example + '.jpg')
    : await request('?image=' + encodeURIComponent(item.id))
  if (!res.ok) throw Error('Image unavailable')
  return res.blob()
}
export const api = async (body?: unknown, query = '') => (await request(query, body)).json()
export const message = (e: unknown) =>
  e instanceof Error ? e.message : 'Something went wrong. Please retry.'

export async function authSettings(signal: AbortSignal) {
  const res = await fetch(url + '/auth/v1/settings', {
    headers: { apikey: key! },
    signal,
    cache: 'no-store',
  })
  if (!res.ok) throw Error('Could not load sign-in options.')
  const settings = await res.json()
  return {
    signup:
      settings.disable_signup === false &&
      settings.mailer_autoconfirm === false &&
      settings.external.email === true,
    google: settings.external.google === true,
    apple: settings.external.apple === true,
  }
}
