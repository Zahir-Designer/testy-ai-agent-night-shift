// Part 4 of the page, "Good to know": what went wrong, stops, dropped connections and what the proof means.
import { duration } from './public/format.js'
import { MISSING, para } from './report-text.mjs'
import { times } from './report-words.mjs'

const wentWrongOf = morning => (morning.wentWrong ?? []).filter(text => !text.startsWith('The process stopped without notice'))

function stopNotes({ stops, c }) {
  if (stops.stops === 0) return []
  const away = stops.downtimeMs === null
    ? 'It has not started again, or the time it was off was not recorded.'
    : `It was off for ${duration(stops.downtimeMs)} in all, and that time is not counted as work.`
  return [para(`TESTY was stopped ${times(stops.stops)}.`, c(away))]
}

function statusNotes({ running, status }) {
  if (running) return [para('The shift is still running.', 'This page shows what was recorded so far, and the numbers can still change.')]
  if (status === 'finished') return []
  const how = status === 'error' ? 'stopped by an error' : 'cut off or stopped'
  return [para('The shift did not finish.', `It was ${how}; it can be resumed and carries on from its last saved step.`)]
}

function connectionNotes({ reconnects }) {
  if (reconnects === null || reconnects <= 0) return []
  return [para(`The connection to Tirion dropped ${times(reconnects)}.`, 'Each time TESTY reconnected and carried on in the same session.')]
}

// Said first, and only when nothing was stopped and nothing went wrong.
function calmNotes({ stops, reconnects }, wentWrong) {
  if (wentWrong.length > 0 || stops.stops > 0) return []
  if (reconnects === 0) return [para('Nothing went wrong.', 'No step failed, TESTY was never stopped, and no connection dropped.')]
  if (reconnects === null) return [para('Nothing went wrong.', `Dropped connections: ${MISSING}.`)]
  return []
}

function sampleNotes({ morning, sampleTested, c }) {
  if (!morning.sampleNote || sampleTested === false) return []
  return [para('The faults were put there on purpose.', c(morning.sampleNote))]
}

const PROOF_NOTE = para('What the proof means.', 'It describes these recorded runs. It is not a promise that a test can never fail again.')

export function notesHtml(facts) {
  const wentWrong = wentWrongOf(facts.morning)
  const notes = [
    ...calmNotes(facts, wentWrong),
    ...wentWrong.map(text => para('Something went wrong.', facts.c(text))),
    ...stopNotes(facts),
    ...statusNotes(facts),
    ...connectionNotes(facts),
    ...sampleNotes(facts),
    PROOF_NOTE
  ]
  return `<div class="note">${notes.join('')}</div>`
}
