// Whether TESTY is busy, and with what. One answer for the overview and for every place that takes the one work slot:
// a shift counts wherever it was started, because a shift started in the terminal is just as much a shift.
import { activeMs } from '../crew/timeline.mjs'
import { HttpError } from './guard.mjs'
import { JOB_RUNNING, jobTitle } from './jobs.mjs'
import { liveShift, readShift, shiftTitle } from './shift-state.mjs'

const SHIFT_RUNNING = 'A shift is already running. Wait for it to finish.'

// The latest end of a shift: its budget less the time it has worked, never earlier than now. It may finish sooner.
function latestEnd(state, now) {
  return new Date(now + Math.max(0, state.config.durationMs - activeMs(state, now))).toISOString()
}

function shiftBusy({ id, entry, slot, now }) {
  return {
    kind: 'shift',
    id,
    title: shiftTitle(entry?.state.config),
    canStop: Boolean(slot),
    startedAt: entry?.state.createdAt ?? slot.startedAt,
    endsAt: entry ? latestEnd(entry.state, now) : null,
    progress: null
  }
}

// A website or project test has no known end, only a count of finished runs once it is running.
function progressOf(job) {
  return job?.status === 'running' ? { done: job.runs?.length ?? 0, total: job.repetitions } : null
}

function jobBusy(ctx, slot) {
  const job = ctx.jobs.read(slot.id)
  return { kind: slot.kind, id: slot.id, title: job ? jobTitle(job) : slot.id, canStop: true, startedAt: slot.startedAt, endsAt: null, progress: progressOf(job) }
}

// `null` when nothing is running. Work this console started wins; otherwise a live shift started elsewhere.
export function currentBusy(ctx, now = Date.now()) {
  const slot = ctx.work.current
  if (slot && slot.kind !== 'shift') return jobBusy(ctx, slot)
  if (slot) return shiftBusy({ id: slot.id, entry: readShift(ctx.runsDir, slot.id), slot, now })
  const entry = liveShift(ctx.runsDir)
  return entry ? shiftBusy({ id: entry.state.id, entry, slot: null, now }) : null
}

// Refuses with a plain sentence while anything is running.
export function assertFree(ctx) {
  if (liveShift(ctx.runsDir)) throw new HttpError(409, SHIFT_RUNNING)
  if (ctx.work.current) throw new HttpError(409, JOB_RUNNING)
}

// Takes the one work slot, or refuses.
export function takeSlot(ctx, kind, id) {
  assertFree(ctx)
  return ctx.work.begin(kind, id)
}
