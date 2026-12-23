// Part 3 of the page, "How the shift went": the moments from the log, in order.
import { shiftMoments } from './report-log.mjs'
import { escapeHtml } from './report-safe.mjs'
import { MISSING } from './report-text.mjs'
import { causeEntry } from './report-words.mjs'

function repairInfo(measured, patchId) {
  const item = measured.find(problem => problem.patch?.id === patchId)
  return { title: item ? causeEntry(item.cause, '').title : 'A test', verified: item?.patch?.verdict === 'verified', verdict: item?.patch?.verdict }
}

function momentsOf({ entries, measured, clean, clock, running, startAt }) {
  const moments = shiftMoments(entries, {
    describeCause: (cause, text) => causeEntry(cause, clean(text)),
    repairs: patchId => repairInfo(measured, patchId),
    clockTime: iso => clock.time(iso),
    running
  })
  if (startAt && !moments.some(moment => moment.title === 'The shift started')) {
    moments.unshift({ at: startAt, title: 'The shift started', note: 'From here, TESTY worked by itself.' })
  }
  return moments
}

function momentHtml({ c, clock, startAt }, moment) {
  const otherDay = startAt && clock.dayKey(moment.at) !== clock.dayKey(startAt) ? `<small>${c(clock.shortDate(moment.at))}</small>` : ''
  return `<li><time datetime="${escapeHtml(moment.at)}">${c(clock.time(moment.at))}${otherDay}</time><div><strong>${c(moment.title)}</strong><span>${c(moment.note)}</span></div></li>`
}

export function shiftHtml(facts) {
  const moments = momentsOf(facts)
  if (moments.length === 0) return `<p class="empty">The log of this shift has no moments to show: ${MISSING}.</p>`
  return `<ol class="time">${moments.map(moment => momentHtml(facts, moment)).join('')}</ol>`
}
