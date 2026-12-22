// The measurement lines of a test file's report section: how often each test failed, the clean run
// chance, the changes of cause, and who spoiled whose shared record. Input is the saved findings of
// the completed rounds, oldest first, as `{ patrol, finding }`.
import { describeCauseChange } from './cause-history.mjs'
import { cleanRunChance, combineRounds, percentOf } from './measures.mjs'

export const measuresOf = items => combineRounds(items.map(item => item.finding.counts ?? []))

const setupName = row => (row.setup === 'alone' ? 'Alone' : 'Together')
const percent = value => (value === null ? 'n/a' : `${value}%`)
const attemptsOf = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`

// The label never appears without the pass rate and the number of attempts it rests on.
function measureLine(row) {
  return `- ${setupName(row)}, "${row.test}": passed ${row.passed} of ${attemptsOf(row.attempts, 'attempt')} (${percent(row.passPercent)}): **${row.label}** (${attemptsOf(row.failed, 'failure')} in ${attemptsOf(row.attempts, 'attempt')}).`
}

export function measureLines(items) {
  return [...measuresOf(items).map(measureLine), '']
}

const wholeFileSentence = (chance, what) => `${chance.clean} of ${attemptsOf(chance.runs, what)} had every test pass (${percent(chance.percent)})`

// Before the repair: the Investigator's whole-file runs. After: the Verifier's proof runs of the repaired file.
export function cleanRunLines(items, patch) {
  const before = cleanRunChance(items.flatMap(item => item.finding.cleanRuns ?? []))
  const proof = patch?.status?.fixed
  const after = proof ? `${proof.passed} of ${attemptsOf(proof.total, 'proof run')} had every test pass (${percent(percentOf(proof.passed, proof.total))})` : null
  return [
    `- Clean run chance before the repair: ${before.runs > 0 ? wholeFileSentence(before, 'whole-file run') : 'not measured'}.`,
    `- Clean run chance after the repair: ${after ?? 'not measured, because no repair has been checked yet'}.`,
    ''
  ]
}

export function causeChangeLines(items) {
  const lines = items.filter(item => item.finding.causeChange).map(item => `- ${describeCauseChange(item.finding.causeChange, item.finding.round ?? item.patrol)}`)
  return lines.length > 0 ? [...lines, ''] : []
}

// Two separate facts: the test that changed the record, and the test that suffered from it.
export function sharedRecordLines(items) {
  const shared = items.findLast(item => item.finding.sharedRecord)?.finding.sharedRecord
  if (!shared) return []
  return [
    `- Test that changed the record: "${shared.changedBy}" (it ${shared.action}d claim #${shared.claimId}).`,
    `- Test that suffered: "${shared.suffered}" (it found claim #${shared.claimId} already ${shared.seenStatus}).`,
    ''
  ]
}
