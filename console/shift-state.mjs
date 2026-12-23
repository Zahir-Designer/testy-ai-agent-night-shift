// What a shift saved under runs/<id>/ says about itself: which shifts exist, whether a process is alive for one,
// and what to call it. Shared by everything that reads shifts, so the answer is the same everywhere.
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { processIsAlive } from '../crew/lock.mjs'
import { createStore } from '../crew/store.mjs'
import { isSafeId } from './ids.mjs'

const MINUTE_MS = 60_000
// The two presets in shifts.mjs differ in their time budget: a quick try is 15 minutes, an overnight shift 6.5 hours.
const TITLES_BY_BUDGET = new Map([[15 * MINUTE_MS, 'quick try'], [390 * MINUTE_MS, 'long shift']])

export const shiftTitle = config => `Sample app, ${TITLES_BY_BUDGET.get(config?.durationMs) ?? 'shift'}`

export function readShift(runsDir, id) {
  if (!isSafeId(id)) return null
  const store = createStore(join(runsDir, id))
  const state = store.readJson('shift.json')
  return state ? { store, state } : null
}

// The process named in the lock file, when it is still alive.
function livePid(store) {
  let lock = null
  try {
    lock = store.readJson('shift.lock')
  } catch {
    return null
  }
  return Number.isInteger(lock?.pid) && processIsAlive(lock.pid) ? lock.pid : null
}

// "interrupted" is a shift that says it is running while no process is: it was cut off and can be resumed.
export function shiftStatus({ store, state }) {
  if (livePid(store)) return 'running'
  return state.status === 'running' ? 'interrupted' : state.status
}

export function shiftEntries(runsDir) {
  let names = []
  try {
    names = readdirSync(runsDir)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  return names.map(name => readShift(runsDir, name)).filter(Boolean)
}

export const liveShift = runsDir => shiftEntries(runsDir).find(entry => shiftStatus(entry) === 'running') ?? null

export const roundsFinished = state => state.patrols.filter(patrol => patrol.endedAt).length
