// The words about waiting: how long until the next test, which run is going, what is running and since when.
// Pure functions: the clock is passed in, nothing is made up, and a missing value is said to be missing.

const MINUTE_MS = 60_000
const KIND_NAME = { shift: 'Shift', website: 'Website test', project: 'Project test' }

// "1 h 7 min", "45 min". The end is rounded up to a whole minute, so the words never promise too early.
export function spell(ms) {
  const minutes = Math.max(0, Math.ceil(ms / MINUTE_MS))
  if (minutes === 0) return 'under 1 min'
  const hours = Math.floor(minutes / 60)
  return hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes} min`
}

// The run being worked on is the one after the runs already done.
function runWords(progress) {
  if (!Number.isInteger(progress?.done) || !Number.isInteger(progress?.total)) return null
  return `Run ${Math.min(progress.done + 1, progress.total)} of ${progress.total}`
}

// What to show while TESTY is busy: the time left when the work has a known end, else which run, else "Busy".
// `lead` starts the time sentence, so the top bar and a start button can each use their own words.
export function waitWords(busy, now = Date.now(), lead = 'Next test in') {
  if (!busy) return null
  const end = Date.parse(busy.endsAt ?? '')
  if (Number.isFinite(end)) return `${lead} ${spell(end - now)}`
  return runWords(busy.progress) ?? 'Busy'
}

export const workName = busy => busy.title || KIND_NAME[busy.kind] || 'Work in progress'

export function startedWords(iso) {
  const date = new Date(iso ?? '')
  if (Number.isNaN(date.getTime())) return 'not recorded'
  return date.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}
