// Gathers the facts of one shift once. Every part of the report page is a pure function from these facts to HTML.
import { loadReportAssets } from './report-assets.mjs'
import { parseLog } from './report-log.mjs'
import { createDiffCleaner, createProseCleaner, escapeHtml } from './report-safe.mjs'
import { createClock } from './report-time.mjs'
import { isNumber } from './report-text.mjs'
import { causeEntry } from './report-words.mjs'

const ENDED_EARLY = new Set(['interrupted', 'stopped', 'error'])

// Why a problem counts as failed, repaired or in need of a person. Only a verified repair is "repaired".
export function classify(problem) {
  const failed = problem.cause !== 'inconclusive' || (problem.counts ?? []).some(row => row.failed > 0)
  const bug = failed && problem.cause === 'app-bug'
  const repaired = failed && !bug && problem.patch?.verdict === 'verified'
  return { failed, bug, repaired, unsure: failed && !bug && !repaired }
}

// Time between the end of one session and the start of the next, or null when a time is missing.
function gapBetween(session, next) {
  const gap = Date.parse(next.startedAt) - Date.parse(session.endedAt ?? session.lastBeat)
  return Number.isFinite(gap) ? Math.max(0, gap) : null
}

// Stops: every session that ended before the shift was finished, and the time until the next one began.
export function stopsOf(sessions, status) {
  const gaps = sessions.slice(0, -1).map((session, index) => gapBetween(session, sessions[index + 1]))
  const lastStopped = sessions.length > 0 && ENDED_EARLY.has(status)
  return {
    stops: gaps.length + (lastStopped ? 1 : 0),
    restarts: gaps.length,
    downtimeMs: gaps.includes(null) ? null : gaps.reduce((total, gap) => total + gap, 0)
  }
}

function tallyOf(failedOnes, measured, morning, running) {
  const howMany = flag => failedOnes.filter(item => item.flags[flag]).length
  return {
    repaired: howMany('repaired'),
    bugs: howMany('bug'),
    unsure: howMany('unsure'),
    other: (morning.generalNeeds ?? []).length,
    measured: measured.length,
    running
  }
}

function shiftTimes(sessions, running) {
  const last = sessions.at(-1)
  return { startAt: sessions[0]?.startedAt ?? null, endAt: running ? null : last?.endedAt ?? last?.lastBeat ?? null }
}

export function gatherFacts(input) {
  const { morning = {}, log = '', sessions = [], status = 'finished', diffs = {}, answers = {}, includeAnswers = false } = input
  const clean = createProseCleaner({ projectRoot: input.projectRoot, hide: input.hide })
  const cleanDiffLine = createDiffCleaner({ projectRoot: input.projectRoot, hide: input.hide })
  const running = status === 'running'
  const measured = (morning.problems ?? []).filter(problem => problem.measured)
  const items = measured.map(problem => ({ problem, flags: classify(problem), entry: causeEntry(problem.cause, clean(problem.plain ?? '')) }))
  const failedOnes = items.filter(item => item.flags.failed)
  const times = shiftTimes(sessions, running)
  const clock = createClock(input.timeZone)
  return {
    morning, status, running, sessions, measured, failedOnes, clean, clock, diffs, answers, includeAnswers, ...times,
    c: value => escapeHtml(clean(value)),
    diffLine: (line, file) => escapeHtml(cleanDiffLine(line, file)),
    assets: input.assets ?? loadReportAssets(),
    entries: parseLog(log),
    tally: tallyOf(failedOnes, measured, morning, running),
    stops: stopsOf(sessions, status),
    reconnects: isNumber(input.reconnects) ? input.reconnects : null,
    sampleTested: input.sampleTested,
    dateText: clock.longDate(times.startAt),
    zone: clock.zoneName(times.startAt)
  }
}
