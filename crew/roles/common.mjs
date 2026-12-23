import { SUSPECTS } from '../suspects.mjs'

export const patrolKey = number => `p${String(number).padStart(3, '0')}`

// The same seeds are used for every setup in a patrol; a new patrol uses new seeds, so each
// patrol is a genuinely new batch against the same app build.
export function seedFor(patrol, repetition, repetitions) {
  return (patrol - 1) * repetitions + repetition
}

export const suspectById = id => SUSPECTS.find(suspect => suspect.id === id)

// Runs one finished-once step. An ordinary failure is saved as the step's result so the shift can
// carry on; a stop request is not a failure and must not be saved.
export function guarded(ctx, role, key, work) {
  return ctx.ledger.run(key, async () => {
    try {
      return await work()
    } catch (error) {
      if (ctx.signal?.aborted) throw error
      ctx.log(role, `Step ${key} failed: ${error.message}`)
      return { status: 'error', error: error.message }
    }
  })
}

// Patches are saved once per Tirion call: patches/<id>.diff, <id>.json (origin), <id>.status.json (latest verdict).
export function savedPatch(ctx, id) {
  const origin = ctx.store.readJson(`patches/${id}.json`)
  return origin ? { ...origin, status: ctx.store.readJson(`patches/${id}.status.json`) } : null
}

export function latestPatch(ctx, suspectId) {
  const ids = ctx.store.list('patches').filter(name => name.endsWith('.json') && !name.endsWith('.status.json'))
    .map(name => name.replace('.json', '')).filter(id => id.endsWith(`-${suspectId}`))
  const id = ids.at(-1)
  return id ? savedPatch(ctx, id) : null
}
