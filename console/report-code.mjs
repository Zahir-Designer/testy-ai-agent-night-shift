// Part 5 of the page, "For developers": the exact lines of every change, marked with + and - as well as colour.
import { plural } from './public/format.js'
import { MISSING, isNumber } from './report-text.mjs'

const MOST_DIFF_LINES = 200
const SKIPPED_LINE = /^(@@|\\|diff --git)/

// The lines after the first `@@`, without headers; null when the text has no change in it.
function diffRows(text) {
  const lines = String(text ?? '').split('\n')
  const first = lines.findIndex(line => line.startsWith('@@'))
  if (first === -1) return null
  const rows = lines.slice(first).filter(line => !SKIPPED_LINE.test(line))
  if (rows.at(-1) === '') rows.pop()
  return rows
}

function lineKind(line) {
  if (line.startsWith('+')) return 'add'
  if (line.startsWith('-')) return 'cut'
  return 'same'
}

// A line of the change is shown exactly as written, except for what is private (the narrower rule for code).
function linesHtml({ diffLine }, rows, file) {
  const shown = rows.slice(0, MOST_DIFF_LINES).map(line => `<span class="${lineKind(line)}">${diffLine(line, file)}</span>`)
  if (rows.length > MOST_DIFF_LINES) shown.push(`<span class="same">... ${rows.length - MOST_DIFF_LINES} more lines in the change</span>`)
  return shown.join('')
}

function headHtml(c, patch, entry) {
  const sized = isNumber(patch.added) && isNumber(patch.removed) ? `: ${c(plural(patch.added, 'line'))} added, ${patch.removed} removed` : ''
  return `<p><strong>${c(entry.title)}</strong><br>${c(patch.file)}${sized}</p>`
}

function blockHtml(facts, { problem, entry }) {
  const { c, diffs } = facts
  const head = headHtml(c, problem.patch, entry)
  const rows = diffRows(diffs[problem.patch.id])
  if (!rows) return `<div class="code">${head}<p>The exact lines were ${MISSING}.</p></div>`
  return `<div class="code">${head}<pre>${linesHtml(facts, rows, problem.patch.file)}</pre></div>`
}

export function codeHtml(facts) {
  const changed = facts.failedOnes.filter(item => item.problem.patch)
  if (changed.length === 0) return '<p class="empty">No code was changed. TESTY never changes the app, and it did not change any test.</p>'
  return changed.map(item => blockHtml(facts, item)).join('')
}
