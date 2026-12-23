// The "Before" and "After" strips of one finding: the counts in text and the bars drawn from the log.
import { barsSvg, countedRuns, groupSize } from './report-bars.mjs'
import { runsOf } from './report-log.mjs'
import { MISSING, count, isNumber } from './report-text.mjs'

// The runs of the test before any repair: from the log when it has them, else only the counts of the results.
export function beforeOf(entries, problem) {
  const runs = runsOf(entries, problem.id)
  if (runs.length > 0) return { runs, counts: { total: runs.length, passed: runs.filter(run => run.ok).length } }
  const before = problem.cleanRunChance?.before
  const known = isNumber(before?.runs) && isNumber(before.clean) && before.runs > 0
  return { runs: null, counts: known ? { total: before.runs, passed: before.clean } : null }
}

export const proofOf = patch => (isNumber(patch?.fixedRuns?.total) && isNumber(patch.fixedRuns.passed) ? patch.fixedRuns : null)

function stripHtml(label, runs, counts, scale) {
  if (!counts) return `<div class="strip"><span>${label}</span><span></span><b>${MISSING}</b></div>`
  const text = `${count(counts.passed)} of ${count(counts.total)} passed`
  const note = scale.size > 1 ? ` Each bar stands for ${scale.size} runs.` : ''
  const barLabel = `${label}: ${text.replace(' passed', ' runs passed')}.${note}`
  const bars = runs ? barsSvg(runs, { ...scale, label: barLabel }) : '<span></span>'
  return `<div class="strip"><span>${label}</span>${bars}<b>${text}</b></div>`
}

// Both strips share one scale, so a bar means the same in both.
export function stripsOf(before, proof, hasPatch) {
  const totals = [before.counts?.total ?? 0, proof?.total ?? 0]
  const size = groupSize(...totals)
  const scale = { size, scaleBars: Math.ceil(Math.max(...totals) / size) }
  const strips = [stripHtml(hasPatch || proof ? 'Before' : 'Now', before.runs, before.counts, scale)]
  if (proof) strips.push(stripHtml('After', countedRuns(proof.passed, proof.total), proof, scale))
  return { size, html: strips.join('') }
}

const gnote = (c, note) => `<p class="gnote">${c(note)}</p>`

// The order of the proof runs is only worth a note when some of them failed: when all passed, the order says nothing.
export function chartNotes(c, size, proof) {
  const notes = []
  if (size > 1) notes.push(`Each bar stands for ${size} neighbouring runs. A bar is orange when any run in it failed.`)
  if (proof && proof.passed < proof.total) notes.push('The order of the proof runs was not recorded, so the passes are drawn first.')
  return notes.map(note => gnote(c, note)).join('')
}
