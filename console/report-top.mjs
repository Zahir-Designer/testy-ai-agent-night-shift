// The top of the page: the name, the headline with its sentence, the picture and the four numbers.
import { duration, plural } from './public/format.js'
import { escapeHtml } from './report-safe.mjs'
import { MISSING, count, isNumber } from './report-text.mjs'
import { headline, times } from './report-words.mjs'

const END_NOTES = new Map([
  ['finished', ''],
  ['error', ' (stopped by an error)']
])

function whenText({ running, clock, startAt, endAt, status }) {
  if (running) return `TESTY has been testing alone since ${clock.time(startAt)} and is still running.`
  if (!startAt || !endAt) return `The times of this shift are ${MISSING}.`
  const otherDay = clock.dayKey(endAt) === clock.dayKey(startAt) ? '' : ` on ${clock.shortDate(endAt)}`
  const endNote = END_NOTES.get(status) ?? ' (not finished)'
  return `TESTY tested alone from ${clock.time(startAt)} to ${clock.time(endAt)}${otherDay}${endNote}.`
}

function roundsText(rounds, running) {
  if (rounds === null) return `The number of rounds is ${MISSING}.`
  const so = running ? ' so far' : ''
  return `It finished ${plural(rounds, 'round')}${so}.`
}

function stopText({ stops }) {
  if (stops.stops === 0) return ''
  const total = stops.downtimeMs === null ? '' : `, for ${duration(stops.downtimeMs)} in all`
  return ` TESTY was stopped ${times(stops.stops)}${total}.`
}

// The words under the headline. The rounds stay here, not among the four numbers.
function sentenceOf(facts) {
  const rounds = isNumber(facts.morning.roundsFinished) ? facts.morning.roundsFinished : null
  const text = `${whenText(facts)} ${roundsText(rounds, facts.running)}${stopText(facts)}`
  return `${text} This page shows what it found, what it changed and what you need to do.`
}

// Every attempt in every row of every problem's counts, so the number matches the console.
function testsRun(morning) {
  const rows = (morning.problems ?? []).flatMap(problem => problem.counts ?? [])
  if (rows.length === 0) return MISSING
  return count(rows.reduce((total, row) => total + (isNumber(row.attempts) ? row.attempts : 0), 0))
}

const stat = (label, value) => `<div><span>${label}</span><b>${value}</b></div>`

// TESTY never merges, so the last number is always 0.
function numbersHtml({ c, morning, tally }) {
  const working = isNumber(morning.time?.workingMs) ? duration(morning.time.workingMs) : MISSING
  const stats = [
    stat('Worked alone', c(working)),
    stat('Tests run', testsRun(morning)),
    stat('Repaired and proved', count(tally.repaired)),
    stat('Merged without you', count(0))
  ]
  return `<section class="sum">${stats.join('')}</section>`
}

export function topHtml(facts) {
  const { c, assets, dateText } = facts
  const logo = `<svg class="logo" role="img" aria-label="TESTY" xmlns="http://www.w3.org/2000/svg" viewBox="6 86 1280 352">${assets.logo ?? ''}</svg>`
  const art = assets.sunrise
  return [
    `<div class="top"><strong>${logo}</strong><span>Morning report, ${c(dateText)}</span></div>`,
    `<header class="hero"><h1>${c(headline(facts.tally))}</h1><p>${c(sentenceOf(facts))}</p></header>`,
    `<div class="art" role="img" aria-label="A sunrise over a small town, drawn with typed characters."><pre>${escapeHtml(art.grey)}</pre><pre>${escapeHtml(art.accent)}</pre></div>`,
    numbersHtml(facts)
  ].join('\n')
}
