// The facts of the newest shift for the overview, read from what the crew saved in runs/<id>/.
// The counting reads many files, so it is redone only when shift.json has changed since the last request; the few
// values that move with the clock (status, working time) are always read fresh.
import { findings } from '../crew/findings.mjs'
import { publicationsBySuspect } from '../crew/report-publishing.mjs'
import { measuresOf } from '../crew/report-measures.mjs'
import { latestPatch } from '../crew/roles/common.mjs'
import { SUSPECTS } from '../crew/suspects.mjs'
import { activeMs } from '../crew/timeline.mjs'
import { readShift, roundsFinished, shiftStatus, shiftTitle } from './shift-state.mjs'

// Tirion prints one summary line when a call completes. The last such line is the one that counts.
const COMPLETED_LINE = /^tirion: completed in /
const INPUT_WORDS = ' input and '
const OUTPUT_WORDS = ' output tokens, '
const COUNT = /^[\d,]+$/
const DOLLARS_AND_CENTS = /^\$(\d+)\.(\d{2})$/

const toNumber = text => Number(text.replaceAll(',', ''))
const isDigitOrComma = char => char === ',' || (char >= '0' && char <= '9')

// The digits and commas that end `text`, found by walking back from its end, so long text is read once.
function trailingCount(text) {
  let start = text.length
  while (start > 0 && isDigitOrComma(text[start - 1])) start -= 1
  return text.slice(start)
}

// "<n> input and <n> output tokens, $<d>.<cc>" followed by a comma or the end of the line, read with plain string handling.
function readCostLine(line) {
  const inputAt = line.indexOf(INPUT_WORDS)
  if (inputAt < 0) return null
  const input = trailingCount(line.slice(0, inputAt))
  const afterInput = line.slice(inputAt + INPUT_WORDS.length)
  const outputAt = afterInput.indexOf(OUTPUT_WORDS)
  if (!input || outputAt < 0 || !COUNT.test(afterInput.slice(0, outputAt))) return null
  const cost = DOLLARS_AND_CENTS.exec(afterInput.slice(outputAt + OUTPUT_WORDS.length).split(',', 1)[0])
  return cost ? { input, dollars: cost[1], cents: cost[2] } : null
}

// Whole cents, so adding calls up never drifts. `null` when the call has no such line or its cost is not plain dollars and cents.
export function parseTirionCost(error) {
  const line = String(error ?? '').split('\n').map(text => text.trim()).findLast(text => COMPLETED_LINE.test(text))
  const found = line ? readCostLine(line) : null
  return found ? { inputTokens: toNumber(found.input), costCents: Number(found.dollars) * 100 + Number(found.cents) } : null
}

// One entry per Tirion call that counts against the limit; a call still running has no result yet.
function tirionCalls(store) {
  return store.list('tirion').filter(name => name.endsWith('.started.json')).map(name => store.readJson(`tirion/${name.replace('.started.json', '.result.json')}`) ?? null).filter(result => !result?.signIn)
}

const sum = (values, pick) => values.reduce((total, value) => total + pick(value), 0)

function tirionFacts(store, state) {
  const calls = tirionCalls(store)
  const costs = calls.map(call => parseTirionCost(call?.error))
  const known = costs.every(Boolean)
  return {
    calls: calls.length,
    limit: state.config.maxTirionCalls ?? null,
    durationsMs: calls.filter(Boolean).map(call => call.durationMs),
    costUsd: known ? sum(costs, cost => cost.costCents) / 100 : null,
    inputTokens: known ? sum(costs, cost => cost.inputTokens) : null
  }
}

// What a person asked about the shift: how much was measured, repaired and published.
function measuredFacts({ store, state }) {
  const itemsOf = suspect => findings(store, state, suspect.id)
  const latestCause = items => items.at(-1)?.finding.cause
  return {
    testRuns: sum(SUSPECTS, suspect => sum(measuresOf(itemsOf(suspect)), row => row.attempts)),
    repaired: SUSPECTS.filter(suspect => latestPatch({ store }, suspect.id)?.status?.status === 'verified').length,
    appBugs: SUSPECTS.filter(suspect => latestCause(itemsOf(suspect)) === 'app-bug').length,
    pullRequests: Object.values(publicationsBySuspect(store)).filter(publication => publication.published.pullRequest).length,
    tirion: tirionFacts(store, state)
  }
}

// A session that never wrote its end belongs to a process that is gone, unless the shift is running: it worked until its last heartbeat.
function workingMs(entry, status, now) {
  const { state } = entry
  if (status === 'running') return activeMs(state, now)
  const closed = state.sessions.map(session => ({ ...session, endedAt: session.endedAt ?? session.lastBeat }))
  return activeMs({ ...state, sessions: closed }, now)
}

function clockFacts(entry, now) {
  const { state } = entry
  const status = shiftStatus(entry)
  return {
    id: state.id,
    status,
    title: shiftTitle(state.config),
    roundsFinished: roundsFinished(state),
    intervalMs: state.config.intervalMs,
    workingMs: workingMs(entry, status, now),
    budgetMs: state.config.durationMs
  }
}

// Each reader keeps the answer for the last shift.json it saw, so the console keeps one per server.
export function latestShiftReader() {
  let last = null
  return (runsDir, id, now = Date.now()) => {
    const entry = readShift(runsDir, id)
    if (!entry) return null
    const key = JSON.stringify(entry.state)
    if (last?.key !== key) last = { key, measured: measuredFacts(entry) }
    return { ...clockFacts(entry, now), ...last.measured }
  }
}
