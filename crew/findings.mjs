import { patrolKey } from './roles/common.mjs'

const stepValue = (store, key) => store.readJson(`steps/${key}.json`)?.value ?? null

// The Investigator's saved finding for one suspect in every completed round, oldest first, as `{ patrol, finding }`.
// Only completed rounds count: a round cut short by a stop would skew every count and rate.
// A role that runs after the Investigator in the same round may ask for that round too (`includePatrol`).
export function findings(store, state, suspectId, { includePatrol } = {}) {
  return state.patrols.filter(patrol => patrol.endedAt || patrol.n === includePatrol).map(patrol => ({ patrol: patrol.n, finding: stepValue(store, `${patrolKey(patrol.n)}/investigator/${suspectId}`) })).filter(item => item.finding?.cause)
}
