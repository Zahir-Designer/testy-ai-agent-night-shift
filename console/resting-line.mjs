// What the live screen says while a shift rests between two rounds: a time of day, never a count of seconds.
import { activeMs } from '../crew/timeline.mjs'

const MINUTE_MS = 60_000

// Local time of this computer as hours and minutes, to the nearest minute.
function clockTime(ms) {
  const date = new Date(Math.round(ms / MINUTE_MS) * MINUTE_MS)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

// The shift program starts another round only when the rest is over and working time is left (crew/shift.mjs), so the
// same two facts decide what is said here.
export function restingLine({ patrol, state, now }) {
  const { intervalMs, durationMs, maxPatrols } = state.config
  const finished = `Round ${patrol.n} is finished.`
  if (maxPatrols && state.patrols.length >= maxPatrols) return `${finished} It was the last round, so the shift is about to finish.`
  const budgetEndsAt = now + Math.max(0, durationMs - activeMs(state, now))
  const nextRoundAt = Date.parse(patrol.endedAt) + intervalMs
  if (nextRoundAt >= budgetEndsAt) return `${finished} There is not enough time left for another round, so the shift ends at about ${clockTime(budgetEndsAt)}.`
  if (nextRoundAt <= now) return `Round ${patrol.n + 1} is about to start.`
  return `Resting. Round ${patrol.n + 1} starts at about ${clockTime(nextRoundAt)}.`
}
