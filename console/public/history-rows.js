// History: every shift and test as one list of rows, newest first, and the filters over it. Pure functions of the
// overview data, so the filters and the count can be tested without a page.
import { JOB_STATUS, SHIFT_STATUS, plural } from './format.js'
import { newestShiftLink } from './newest-shift.js'
import { cleanName } from './share-clean.js'

export const TYPE_FILTERS = [
  { id: 'all', label: 'All types' },
  { id: 'shift', label: 'Shifts' },
  { id: 'website', label: 'Website tests' },
  { id: 'project', label: 'Project tests' }
]

export const PERIOD_FILTERS = [
  { id: 'all', label: 'All time' },
  { id: '7', label: 'Last 7 days', days: 7 },
  { id: '30', label: 'Last 30 days', days: 30 }
]

const DAY_MS = 86_400_000

const VERDICT_KIND = { 'Steady pass': 'good', Flaky: 'flaky', 'Steady failure': 'bad', 'Not sure': 'unsure' }

function shiftRow(shift) {
  const [status, kind] = SHIFT_STATUS[shift.status] ?? [shift.status, 'unsure']
  const rounds = Number.isInteger(shift.roundsFinished) ? plural(shift.roundsFinished, 'round') : 'rounds not recorded'
  return { id: shift.id, type: 'shift', name: cleanName(shift.title), createdAt: shift.createdAt, detail: `${rounds}.`, status, kind, href: newestShiftLink([shift])?.href ?? `#/shift/${shift.id}` }
}

function jobLook(job) {
  if (job.status === 'done' && VERDICT_KIND[job.verdict]) return [job.verdict, VERDICT_KIND[job.verdict]]
  return JOB_STATUS[job.status] ?? [job.status, 'unsure']
}

function jobRow(job) {
  const [status, kind] = jobLook(job)
  const detail = job.runs > 0 ? `Passed ${job.passed} of ${plural(job.runs, 'run')}.` : 'No run has finished.'
  return { id: job.id, type: job.kind === 'website' ? 'website' : 'project', name: cleanName(job.title), createdAt: job.createdAt, detail, status, kind, href: `#/job/${job.id}` }
}

const time = row => Date.parse(row.createdAt) || 0

export function rowsOf(overview) {
  const rows = [...(overview?.shifts ?? []).map(shiftRow), ...(overview?.jobs ?? []).map(jobRow)]
  return rows.sort((a, b) => time(b) - time(a))
}

// `choice` is { type, period, query }. A row with no date is placed in no period, so it shows only under All time.
export function filterRows(rows, { type = 'all', period = 'all', query = '' } = {}, now = Date.now()) {
  const days = PERIOD_FILTERS.find(item => item.id === period)?.days
  const words = query.trim().toLowerCase()
  return rows.filter(row => {
    if (type !== 'all' && row.type !== type) return false
    if (days && !(time(row) >= now - days * DAY_MS)) return false
    return words === '' || `${row.name} ${row.id}`.toLowerCase().includes(words)
  })
}
