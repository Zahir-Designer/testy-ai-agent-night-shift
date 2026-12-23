// A shift saved the way the crew saves it, for the console's own tests. Nothing here starts a process.
import { join } from 'node:path'
import { createStore } from '../crew/store.mjs'

export const NOW = Date.parse('2026-12-23T03:00:00Z')
export const stamp = minutes => new Date(NOW - 60_000 * minutes).toISOString()

// `alive` writes a lock that names this test process, which is how a running shift looks to the console.
export function savedShift(runsDir, id, { status = 'running', patrols = [], alive = false, config = {}, createdMinutesAgo = 30 } = {}) {
  const store = createStore(join(runsDir, id))
  store.writeJson('shift.json', {
    id,
    createdAt: stamp(createdMinutesAgo),
    status,
    config: { durationMs: 3_600_000, intervalMs: 60_000, maxPatrols: 2, publish: false, ...config },
    sessions: [{ n: 1, pid: 1, startedAt: stamp(20), lastBeat: stamp(5), endedAt: alive ? undefined : stamp(5), endReason: alive ? undefined : 'interrupted' }],
    patrols,
    reusedSteps: 0
  })
  if (alive) store.writeJson('shift.lock', { pid: process.pid })
  return store
}
