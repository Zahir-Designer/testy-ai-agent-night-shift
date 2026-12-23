// What a person shares: a short summary to paste, the history as one HTML file, and the history as a spreadsheet (CSV).
// All three are plain functions of plain data, so they can be tested with hostile values. Nothing here sends anything.
import { dateMinutes, plural } from './format.js'
import { ANSWER_LABEL, problemLook } from './problem-look.js'
import { cleanName, csvCell, escapeHtml, sharedLink } from './share-clean.js'

const TYPE_LABEL = { shift: 'Shift', website: 'Website test', project: 'Project test' }
const TONES = new Set(['good', 'live', 'warn', 'bad', 'idle', 'flaky', 'bug', 'unsure'])
const typeLabel = type => TYPE_LABEL[type] ?? 'Test'
const tone = kind => (TONES.has(kind) ? kind : 'idle')
const day = (now, timeZone) => dateMinutes(now, timeZone).split(',')[0]

// ---- the report ----

function problemLine(problem, answers) {
  const [word] = problemLook(problem)
  const parts = [`${cleanName(problem.file)}: ${word}.`]
  if (problem.measured && problem.plain) parts.push(`${cleanName(problem.plain)}.`.replace(/\.\.$/, '.'))
  if (problem.patch?.fixedRuns) parts.push(`The repaired test passed ${problem.patch.fixedRuns.passed} of ${plural(problem.patch.fixedRuns.total, 'repeated run')}.`)
  const link = sharedLink(problem.pullRequest?.url)
  if (link) parts.push(`Pull request: ${link}`)
  if (answers[problem.id]) parts.push(`Reviewer says: ${ANSWER_LABEL[answers[problem.id]]}.`)
  return `- ${parts.join(' ')}`
}

// `report` is `morning` from GET /api/shifts/<id>. The person's answers are added only when `withAnswers` is true.
export function reportSummary(report, { withAnswers = false, now = Date.now(), timeZone } = {}) {
  const answers = withAnswers ? report.answers ?? {} : {}
  const summary = (report.summary ?? []).map(cleanName).join(' ') || cleanName(report.greeting)
  return [
    `TESTY morning report, ${day(now, timeZone)}`,
    summary,
    '',
    ...(report.problems ?? []).map(problem => problemLine(problem, answers)),
    '',
    'The numbers are measured results from repeated test runs. TESTY never merges: only you can.'
  ].join('\n')
}

// ---- the history ----

const whenOf = (row, timeZone) => dateMinutes(row.createdAt, timeZone)

export function countWords(shown, total) {
  return total === 0 ? 'Nothing has run yet' : `${shown} of ${total} shown`
}

export function historySummary(rows, { total = rows.length, now = Date.now(), timeZone } = {}) {
  const lines = rows.map(row => `- ${cleanName(row.name)}: ${cleanName(row.status)}. ${whenOf(row, timeZone)}.${row.detail ? ` ${cleanName(row.detail)}` : ''}`)
  return [`TESTY test history, ${day(now, timeZone)}`, countWords(rows.length, total), '', ...lines].join('\n')
}

const CSV_HEADINGS = ['Name', 'Type', 'Date', 'Details', 'Result']

// A byte order mark first, so Excel reads it as UTF-8.
export function historyCsv(rows, { timeZone } = {}) {
  const lines = rows.map(row => [cleanName(row.name), typeLabel(row.type), whenOf(row, timeZone), cleanName(row.detail), cleanName(row.status)])
  return `\ufeff${[CSV_HEADINGS, ...lines].map(cells => cells.map(csvCell).join(',')).join('\r\n')}`
}

const PAGE_STYLE = 'body{margin:0;background:#f9f9f9;color:#262626;font:400 15px/23px system-ui,-apple-system,"Segoe UI",sans-serif}main{max-width:760px;margin:0 auto;padding:48px 24px}h1{font-size:32px;line-height:38px;font-weight:600;letter-spacing:-.02em;margin:0 0 4px}.m{color:#5f5f5f;margin:0}.lead{font-size:18px;line-height:27px;margin:20px 0 28px}article{background:#fff;border:1px solid #e6e6e6;border-radius:12px;padding:20px 24px;margin:0 0 12px;break-inside:avoid}h2{font-size:18px;line-height:26px;font-weight:600;margin:0}article p{margin:4px 0 0}b{font-weight:600}.good{color:#1f7a3d}.live,.warn,.flaky{color:#b93c0a}.bad,.bug{color:#c92a1c}.idle,.unsure{color:#5f5f5c}@media print{body{background:#fff}main{padding:0}}'
const PAGE_POLICY = "default-src 'none'; style-src 'unsafe-inline'"

function historyArticle(row, timeZone) {
  return `<article><h2>${escapeHtml(cleanName(row.name))}</h2><p><b class="${tone(row.kind)}">${escapeHtml(cleanName(row.status))}</b></p><p>${escapeHtml(typeLabel(row.type))}. ${escapeHtml(whenOf(row, timeZone))}.${row.detail ? ` ${escapeHtml(cleanName(row.detail))}` : ''}</p></article>`
}

// One complete page with its styles inside and no script, so it opens anywhere. Every value is escaped.
export function historyPage(rows, { total = rows.length, now = Date.now(), timeZone } = {}) {
  const title = 'TESTY test history'
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${escapeHtml(PAGE_POLICY)}"><title>${title}</title><style>${PAGE_STYLE}</style></head><body><main><h1>${title}</h1><p class="m">${escapeHtml(day(now, timeZone))}</p><p class="lead">${escapeHtml(countWords(rows.length, total))}.</p>${rows.map(row => historyArticle(row, timeZone)).join('')}<p class="m">Made with TESTY. The numbers are measured results from repeated test runs.</p></main></body></html>`
}
