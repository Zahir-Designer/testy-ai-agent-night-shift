export const MIN_ATTEMPTS = 3

const failed = row => row.status !== 'passed'

function groupBy(rows, keyOf) {
  const groups = new Map()
  for (const row of rows) groups.set(keyOf(row), [...(groups.get(keyOf(row)) ?? []), row])
  return groups
}

// Pass and fail counts for each test alone and together, from real attempts only.
export function summarize(rows) {
  return [...groupBy(rows, row => `${row.setup}|${row.test}`).values()].map(group => ({
    setup: group[0].setup,
    test: group[0].test,
    attempts: group.length,
    passed: group.filter(row => !failed(row)).length,
    failed: group.filter(failed).length
  }))
}

// Each rule returns a one-sentence reason when the evidence supports its cause, otherwise null.
function appBugReason({ aloneFailed, alone }) {
  if (aloneFailed.length === 0) return null
  const tests = new Set(aloneFailed.map(row => row.test))
  const everyFailure = [...tests].every(test => alone.filter(row => row.test === test).every(row => failed(row) && row.markers.leftPending))
  return everyFailure
    ? `${[...tests].join('; ')} failed in every attempt on a fresh claim, and the app logged the decision without changing the claim.`
    : null
}

function earlyCheckReason({ aloneFailed }) {
  if (aloneFailed.length === 0 || !aloneFailed.every(row => row.markers.lateSave)) return null
  return 'The test looked at a claim that was still Pending, and the app saved the decision afterwards.'
}

function sharedDataReason({ aloneFailed, togetherFailed }) {
  if (aloneFailed.length > 0 || togetherFailed.length === 0) return null
  if (!togetherFailed.every(row => row.markers.sharedClaim)) return null
  const example = togetherFailed[0].markers.sharedClaim
  return `Every test passed alone. Together, "${togetherFailed[0].test}" opened claim #${example.claimId} after "${example.decidedBy}" had already ${example.action}d it (it showed ${example.seenStatus}).`
}

// The two tests are separate fields: the one that changed the record and the one that suffered from it.
function sharedRecord({ togetherFailed }) {
  const row = togetherFailed.find(item => item.markers.sharedClaim)
  const { claimId, action, seenStatus, decidedBy } = row.markers.sharedClaim
  return { sharedRecord: { claimId, action, seenStatus, changedBy: decidedBy, suffered: row.test } }
}

// [cause, reason when the evidence supports it, extra facts to keep with the finding]
const RULES = [
  ['app-bug', appBugReason],
  ['early-check', earlyCheckReason],
  ['shared-data', sharedDataReason, sharedRecord]
]

function inconclusive(reason, counts) {
  return { cause: 'inconclusive', reason, counts }
}

// Decide from observed attempts only: shared-data, early-check, app-bug or inconclusive.
export function classify(rows, { minAttempts = MIN_ATTEMPTS } = {}) {
  const counts = summarize(rows)
  const alone = rows.filter(row => row.setup === 'alone')
  const together = rows.filter(row => row.setup === 'together')
  const enough = [...groupBy(alone, row => row.test).values()].every(group => group.length >= minAttempts)
  if (alone.length === 0 || !enough) return inconclusive(`Fewer than ${minAttempts} attempts per test alone, which is too few to judge.`, counts)
  const evidence = { alone, aloneFailed: alone.filter(failed), togetherFailed: together.filter(failed) }
  if (evidence.aloneFailed.length === 0 && evidence.togetherFailed.length === 0) {
    return inconclusive('No failure was observed in any attempt, so there is nothing to explain yet.', counts)
  }
  for (const [cause, rule, details] of RULES) {
    const reason = rule(evidence)
    if (reason) return { cause, reason, counts, ...details?.(evidence) }
  }
  return inconclusive('Failures were observed but the app log does not explain all of them.', counts)
}
