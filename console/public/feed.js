// One shared poll of /api/overview. The menu, the top bar, the bottom left card, every start button and the screens
// all read from it, so the console is asked once, not once per widget.
import { api } from './api.js'
import { waitWords } from './countdown.js'
import { poll } from './poll.js'

const POLL_MS = 4000
const CLOCK_MS = 15_000

const listeners = new Set()
const busyChecks = new Set()
let newest = null
let failure = null
let stopPolling = null
let clock = null

function announce(data, error) {
  if (data) newest = data
  failure = data ? null : error
  for (const listener of [...listeners]) listener(data, error)
}

function startPolling() {
  stopPolling ??= poll({ load: () => api('/api/overview'), render: announce, keepGoing: () => true, intervalMs: POLL_MS })
  clock ??= setInterval(() => busyChecks.forEach(check => check()), CLOCK_MS)
}

// Asks again at once, for example after something was started, so the bar does not wait for the next tick.
export function refreshOverview() {
  stopPolling?.()
  stopPolling = null
  startPolling()
}

export const currentOverview = () => newest

// `listener(data, error)` hears every new answer, and the last one at once when there is one. Returns a stop function.
export function watchOverview(listener) {
  listeners.add(listener)
  startPolling()
  if (newest) listener(newest, null)
  else if (failure) listener(null, failure)
  return () => listeners.delete(listener)
}

// `show(busy, now)` is called when what is running changes, and when the minutes in the waiting words change.
// `busy` is null when TESTY is free.
export function watchBusy(show) {
  let shown = null
  const check = () => {
    if (!newest) return
    const busy = newest.busy ?? null
    const now = Date.now()
    const key = JSON.stringify([busy, waitWords(busy, now)])
    if (key === shown) return
    shown = key
    show(busy, now)
  }
  busyChecks.add(check)
  const stopWatching = watchOverview(check)
  return () => {
    busyChecks.delete(check)
    stopWatching()
  }
}
