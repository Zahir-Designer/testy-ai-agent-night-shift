// Chooses the seeds for the proof runs of a repair (rule book section 10): every seed on which the
// Investigator saw a failure first, then its other seeds, then new seeds nobody has used.

export const DEFAULT_PROOF_RUNS = 20
export const MAX_PROOF_RUNS = 500
// New seeds start far above the seeds the patrols use, one block per patrol so no two rounds share one.
const FRESH_SEED_BASE = 1_000_000

const ascending = (a, b) => a - b

export function failingSeeds(rows) {
  return [...new Set(rows.filter(row => row.status !== 'passed').map(row => row.seed))].sort(ascending)
}

// `total` is a minimum for the count: a failing seed is never dropped to make room.
export function proofSeeds({ failed, investigated, total, patrol }) {
  const others = [...new Set(investigated)].filter(seed => !failed.includes(seed))
  const kept = [...failed, ...others.slice(0, Math.max(0, total - failed.length))]
  const fresh = Array.from({ length: Math.max(0, total - kept.length) }, (_, index) => FRESH_SEED_BASE + (patrol - 1) * MAX_PROOF_RUNS + index)
  return [...kept, ...fresh]
}
