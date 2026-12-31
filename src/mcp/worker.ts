import { studioProof } from './studio-proof'
import { studioEnabled } from '../lib/features'
import { artPrompt, design } from './studio-output'
import type { CreativeHistory, Session } from '../lib/creative-history'
import { digest, type LoopStore } from '../lib/store'
import { director, directorProvider, directorTokens } from './autonomy'
import { askDirector } from './director'
import { generate, providers } from './generate'
import { read, reserve, reviewRound, save, settle, type Snapshot } from './creative-loop'
import { styleImage } from './style-image'

export interface WorkerStore {
  owner: string
  loops: LoopStore
  history: CreativeHistory
  image: (id: string) => Promise<Buffer>
}

async function nextImage(s: Snapshot['state'], session: Session, history: CreativeHistory) {
  const concepts = session.events.find((e) => e.kind === 'plan')?.concepts
  if (concepts?.length !== s.concepts) throw Error('Missing concept plan.')
  if (s.used < s.concepts) return { ...concepts[s.used], source: undefined }
  const best = s.ranking.find((x) => x.eligible)
  const n = best?.attempt ?? s.ranking[0].attempt
  const request = session.events.find((x) => x.kind === 'request' && x.attempt === n)
  const review = session.events.find((x) => x.kind === 'review' && x.attempt === n)
  if (request?.kind !== 'request' || review?.kind !== 'review')
    throw Error('Incomplete source review.')
  const source = best ? await history.image(s.loop_id, n) : undefined
  if (best && !source) throw Error('Source artwork unavailable.')
  // Follow the winning concept through any chain of refinements.
  let origin = n
  while (origin > s.concepts) {
    const step = session.events.find((e) => e.kind === 'request' && e.attempt === origin)
    if (step?.kind !== 'request' || !step.from || step.from >= origin) break
    origin = step.from
  }
  return {
    composition: review.composition ?? request.composition ?? concepts[origin - 1]?.composition,
    name: ('Refinement ' + (s.used - s.concepts + 1) + ' · ' + (request.name ?? '#' + n)).slice(
      0,
      90,
    ),
    rationale: review.change,
    prompt: [
      request.prompt.slice(0, 2400),
      'Keep: ' + review.preserve,
      'Correct: ' + review.change,
      ...(best ? [] : ['Start over. Fix these hard failures: ' + review.hard_failures.join(', ')]),
    ].join('\n'),
    source: source ?? undefined,
  }
}

// One durable transition per tick. Losing a revision race must never issue a
// paid call. A stranded in-flight claim is terminal, even after a cold restart.
export async function tick(db: WorkerStore, expectedLoop?: string) {
  const { owner, loops, history } = db
  const row = await read(loops)
  if (!row?.state.worker || (expectedLoop && expectedLoop !== row.state.loop_id)) return 'idle'
  const s = row.state
  const worker = s.worker!
  if (!['ready', 'review', 'generating'].includes(s.phase)) return 'idle'
  const interrupt = async (claim: Snapshot) => {
    claim.state.phase = 'interrupted'
    await save(loops, claim.revision, claim.state)
    return 'interrupted'
  }
  if (worker.pending) {
    if (Date.now() - (worker.since ?? 0) < 300000) return 'busy'
    return interrupt(row)
  }
  if (
    !s.saved ||
    s.checkpoint !== 'final' ||
    s.max_calls > 4 ||
    s.phase === 'generating' ||
    (directorProvider(worker.model) === 'claude' &&
      !worker.model.startsWith('anthropic/') &&
      !process.env.ANTHROPIC_API_KEY) ||
    director(owner, directorProvider(worker.model)) !== worker.model ||
    !providers(owner).includes(s.provider)
  )
    return interrupt(row)
  let claim: Snapshot | undefined
  try {
    const session = await history.get(s.loop_id)
    if (
      !session ||
      session.brief.brief_id !== s.brief_id ||
      session.brief.autonomous?.model !== worker.model ||
      session.brief.provider !== s.provider ||
      session.phase !== s.phase ||
      JSON.stringify(session.brief.references.map((r) => r.id)) !== JSON.stringify(s.style_ids)
    )
      return interrupt(row)
    const document = session.brief.studio
    // An existing layered run was approved for backgrounds only. Never spend
    // another call changing its deliverable after a deployment.
    if (document && (!studioEnabled || !history.publish || document.project !== session.project))
      return interrupt(row)
    const images = await Promise.all(
      s.style_ids.map(async (id, i) => {
        const bytes = await db.image(id)
        if (digest(bytes.toString('base64')) !== worker.hashes[i]) throw Error('Reference changed.')
        return styleImage(bytes)
      }),
    )
    if (Date.now() >= s.expires) return interrupt(row)
    if (worker.calls > 0 && s.phase === 'ready') {
      const art = await nextImage(s, session, history)
      claim = await reserve(
        loops,
        {
          loop_id: s.loop_id,
          attempt: s.used + 1,
          brief_id: s.brief_id,
          style_ids: s.style_ids,
          provider: s.provider,
          prompt: art.prompt,
          name: art.name,
          rationale: art.rationale,
          composition: art.composition,
          mode: art.source ? 'edit' : 'generate',
        },
        row.revision,
      )
      if (!claim) throw Error('No image reservation.')
      const result = await generate(
        s.provider,
        document ? artPrompt(art.prompt, document, art.composition) : art.prompt,
        images,
        fetch,
        art.source,
      )
      await settle(loops, claim, true, result)
      if (document && history.publish) {
        // The paid attempt has settled. A publishing outage must never replay it.
        try {
          await history.publish(
            await design(
              document,
              s.loop_id,
              claim.state.used,
              result.image.data,
              art.name,
              art.composition,
            ),
          )
        } catch {
          console.warn('Studio save failed for a completed Work attempt.')
        }
      }
      return 'generated'
    }
    const planning = worker.calls === 0
    if (
      worker.calls !== (planning ? 0 : s.used) ||
      worker.calls >= 1 + s.max_calls ||
      (planning && (s.used !== 0 || s.phase !== 'ready')) ||
      (!planning && s.phase !== 'review')
    )
      return interrupt(row)
    const request = session.events.find((e) => e.kind === 'request' && e.attempt === s.used)
    const image = planning ? null : await history.image(s.loop_id, s.used)
    if (!planning && (!image || request?.kind !== 'request')) return interrupt(row)
    if (Date.now() >= s.expires) return interrupt(row)
    worker.pending = planning ? 'planning' : 'reviewing'
    worker.since = Date.now()
    worker.calls++
    claim = await save(loops, row.revision, s)
    // Use the same plan and crop as publication without sending a second request.
    let proof
    if (document && image && request?.kind === 'request') {
      const published = await design(
        document,
        s.loop_id,
        s.used,
        image,
        request.name,
        request.composition,
      ).catch(() => undefined)
      if (published?.portable)
        proof = await studioProof({ ...published.portable, text: published.text }, image)
    }
    const { value, usage } = await askDirector(
      worker.model,
      session.brief.text,
      images,
      image && request?.kind === 'request'
        ? {
            kind: 'review',
            image: proof?.data ?? image,
            proof: proof?.note,
            prompt: request.prompt,
          }
        : { kind: 'plan', count: s.concepts },
      !!document,
    )
    worker.inputTokens += usage.input_tokens
    worker.outputTokens += usage.output_tokens
    if ('concepts' in value) {
      if (new Set(value.concepts.map((c) => c.prompt.trim().toLowerCase())).size !== s.concepts)
        return interrupt(claim)
      delete worker.pending
      delete worker.since
      await save(loops, claim.revision, s, {
        event: {
          kind: 'plan',
          attempt: 0,
          concepts: value.concepts,
          ...directorTokens(worker),
        },
      })
      return 'planned'
    }
    await reviewRound(loops, { ...value, loop_id: s.loop_id, attempt: s.used }, claim)
    return 'reviewed'
  } catch {
    // Stop only our own revision. A cancellation or competing worker wins.
    const current = await loops.current()
    if (current?.revision !== (claim ?? row).revision) return 'superseded'
    return interrupt(claim ?? row)
  }
}
