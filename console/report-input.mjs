// Reads one saved shift (read only) into the data the report page needs, and renders it. The route in `api.mjs` can call
// `renderShiftReport(entry, { answers })`; everything else in `report-page.mjs` is pure.
import { fileURLToPath } from 'node:url'
import { readAnswers } from './answers.mjs'
import { buildMorningReport } from './morning.mjs'
import { buildReportPage } from './report-page.mjs'
import { shiftStatus } from './shift-state.mjs'

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url))

export function readReportInput(entry, { now = Date.now(), answers = false, projectRoot = REPO_ROOT, timeZone, hide = [] } = {}) {
  const { store, state } = entry
  const morning = buildMorningReport(entry, now)
  const diffs = {}
  for (const problem of morning.problems) if (problem.patch) diffs[problem.patch.id] = store.readText(`patches/${problem.patch.id}.diff`)
  const results = store.list('tirion').filter(name => name.endsWith('.result.json')).map(name => store.readJson(`tirion/${name}`))
  return {
    morning,
    log: store.readText('night-shift.log', ''),
    sessions: state.sessions ?? [],
    status: shiftStatus(entry),
    diffs,
    reconnects: results.reduce((total, result) => total + (result?.reconnects ?? 0), 0),
    includeAnswers: answers,
    answers: answers ? readAnswers(store) : {},
    projectRoot,
    timeZone,
    hide
  }
}

export const renderShiftReport = (entry, options = {}) => buildReportPage(readReportInput(entry, options))
