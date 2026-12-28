import type { Settings } from '@/lib/directions'
import { createClient } from '@supabase/supabase-js'
import type { BriefSummary } from '@/lib/briefs'
import { clipTypes, uploadName, type Clip, type Library, type Reference } from '@/lib/model'
import { clipKind, still } from './clip'
const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
export const cloud =
  url && key
    ? createClient(url, key, { auth: { detectSessionInUrl: false, flowType: 'pkce' } })
    : null
export const mcpLibrary = cloud ? 'hosted' : 'local'
export type State = Library & {
  gutPreview?: boolean
  // Missing until the hosted database can store briefs.
  briefs?: BriefSummary[] | null
  setupScope?: string
  settings: Settings
  retainsOriginals?: boolean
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
export async function request(query = '', body?: unknown, signal?: AbortSignal) {
  const headers = await authHeaders()
  if (body && !(body instanceof FormData)) headers.set('Content-Type', 'application/json')
  const res = await fetch('/api/library' + query, {
    cache: query.startsWith('?preview=') ? 'default' : 'no-store',
    headers,
    signal,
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
async function clipStore(id: string, type: Clip) {
  const { data } = await cloud!.auth.getSession()
  if (!data.session) throw Error('Sign in to Slopless.')
  return {
    bucket: cloud!.storage.from('slopless'),
    path: data.session.user.id + '/' + id + '.' + type,
  }
}
export async function referenceClip(item: Reference) {
  if (!cloud) return (await request('?clip=' + encodeURIComponent(item.id))).blob()
  const { bucket, path } = await clipStore(item.id, item.clip!)
  const { data, error } = await bucket.download(path)
  if (error) throw Error('Video unavailable')
  return data
}
export async function saveReference(
  data: FormData,
  file: File,
  repeated = false,
): Promise<Reference> {
  for (const key of ['id', 'clip', 'video']) data.delete(key)
  data.set('file', uploadName(file.name))
  data.set('repeated', String(repeated))
  const type = clipKind(file)
  if (!type) {
    data.set('image', file)
    return api(data)
  }
  // Briefs and analysis use a still. The moving original is kept beside it.
  data.set('image', await still(file, type))
  data.set('clip', type)
  if (!cloud) {
    data.set('video', file)
    return api(data)
  }
  // Clips are larger than a hosted request allows, so they go directly to private storage.
  const id = crypto.randomUUID()
  data.set('id', id)
  const { bucket, path } = await clipStore(id, type)
  const { error } = await bucket.upload(path, file, { contentType: clipTypes[type] })
  if (error) throw Error('Could not upload the video. Please try again.')
  try {
    return await api(data)
  } catch (error) {
    await bucket.remove([path])
    throw error
  }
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
