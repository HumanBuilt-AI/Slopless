import { cloud } from './client'
import { layout, type Layout } from '@/lib/studio'

export async function revisions(id: string) {
  const key = 'slopless.studio.v1.' + id
  if (!cloud) {
    const read = (): Layout[] => JSON.parse(localStorage.getItem(key) ?? '[]')
    return {
      mode: 'This browser',
      list: read().map((layoutItem) => layout.parse(layoutItem)),
      append: async (body: Layout, revision: number) => {
        const old = read()
        if (old.length !== revision - 1) throw Error('Newer revision found. Reopen Studio first.')
        localStorage.setItem(key, JSON.stringify([...old, body]))
      },
    }
  }
  const db = cloud,
    owner = (await db.auth.getSession()).data.session?.user.id
  if (!owner) throw Error('Sign in again to load revisions.')
  const table = 'slo_studio_revisions'
  const { data, error } = await db
    .from(table)
    .select('revision,body')
    .eq('owner', owner)
    .eq('brief_id', id)
    .order('revision', { ascending: false })
    .limit(20)
  if (error)
    throw Error('Cloud revisions unavailable. Check the Studio migration and your connection.')
  return {
    mode: 'Cloud',
    latest: Number(data[0]?.revision ?? 0),
    list: data.reverse().map((row) => layout.parse(row.body)),
    append: async (body: Layout, revision: number) => {
      const { error } = await db.from(table).insert({ owner, brief_id: id, body, revision })
      if (error)
        throw Error(
          error.code === '23505'
            ? 'Newer revision found. Reopen Studio first.'
            : 'Revision could not be saved. Check your connection and brief.',
        )
    },
  }
}
