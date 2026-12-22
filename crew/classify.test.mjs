import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { classify } from './classify.mjs'
import { markRows } from './evidence.mjs'
import { SUSPECTS } from './suspects.mjs'

const view = (seq, claimId, status) => ({ seq, kind: 'view', claimId, status })
const decide = (seq, claimId, action, before, after) => ({ seq, kind: 'decide', claimId, action, before, after })

function batch(setup, repetition, rows) {
  return markRows(rows.map(row => ({ setup, repetition, status: 'passed', error: '', ...row })))
}

const passing = (test, claimId, action, after) => ({ test, status: 'passed', events: [view(1, claimId, 'Pending'), decide(2, claimId, action, 'Pending', after), view(3, claimId, after)] })

function sharedRun(repetition) {
  return batch('together', repetition, [
    passing('approve', 1, 'approve', 'Approved'),
    { test: 'reject', status: 'failed', events: [view(4, 1, 'Approved')] }
  ])
}

const aloneRun = (repetition, test, action, after) => batch('alone', repetition, [passing(test, 1, action, after)])
const repetitions = [1, 2, 3]

test('shared data: each test passes alone and the failing one saw a claim another test had decided', () => {
  const rows = repetitions.flatMap(n => [...aloneRun(n, 'approve', 'approve', 'Approved'), ...aloneRun(n, 'reject', 'reject', 'Rejected'), ...sharedRun(n)])
  const result = classify(rows)
  assert.equal(result.cause, 'shared-data')
  assert.match(result.reason, /claim #1/)
  assert.deepEqual(result.sharedRecord, { claimId: 1, action: 'approve', seenStatus: 'Approved', changedBy: 'approve', suffered: 'reject' })
  assert.deepEqual(result.counts.find(item => item.setup === 'together' && item.test === 'reject'), { setup: 'together', test: 'reject', attempts: 3, passed: 0, failed: 3 })
})

test('shared data is not claimed when a failure together is unexplained by the app log', () => {
  const unexplained = batch('together', 1, [{ test: 'reject', status: 'failed', events: [view(1, 2, 'Pending')] }])
  const rows = [...repetitions.flatMap(n => aloneRun(n, 'reject', 'reject', 'Rejected')), ...unexplained]
  assert.equal(classify(rows).cause, 'inconclusive')
})

function earlyRun(n, late) {
  const events = late
    ? [view(1, 1, 'Pending'), view(2, 1, 'Pending'), decide(3, 1, 'reject', 'Pending', 'Rejected')]
    : [view(1, 1, 'Pending'), decide(2, 1, 'reject', 'Pending', 'Rejected'), view(3, 1, 'Rejected')]
  return batch('alone', n, [{ test: 'reject', status: late ? 'failed' : 'passed', events }])
}

test('early check: failures show the decision landing after the test looked', () => {
  const result = classify([...earlyRun(1, true), ...earlyRun(2, false), ...earlyRun(3, true), ...earlyRun(4, false)])
  assert.equal(result.cause, 'early-check')
})

function brokenRun(n) {
  return batch('alone', n, [{ test: 'reject', status: 'failed', events: [view(1, 1, 'Pending'), decide(2, 1, 'reject', 'Pending', 'Pending'), view(3, 1, 'Pending')] }])
}

test('app bug: the decision never took effect on a fresh claim, in every attempt', () => {
  assert.equal(classify(repetitions.flatMap(brokenRun)).cause, 'app-bug')
  assert.equal(classify(repetitions.flatMap(brokenRun)).sharedRecord, undefined, 'only shared data names two tests')
  const mixed = [...repetitions.flatMap(brokenRun), ...aloneRun(4, 'reject', 'reject', 'Rejected')]
  assert.notEqual(classify(mixed).cause, 'app-bug')
})

test('inconclusive without enough attempts, without any failure, or when failures are unexplained', () => {
  assert.equal(classify([]).cause, 'inconclusive')
  assert.match(classify(brokenRun(1)).reason, /too few/)
  assert.match(classify([...earlyRun(1, true), ...earlyRun(2, true)]).reason, /too few/)
  assert.match(classify(repetitions.flatMap(n => aloneRun(n, 'approve', 'approve', 'Approved'))).reason, /No failure/)
  const unexplained = repetitions.map(n => batch('alone', n, [{ test: 'reject', status: 'timedOut', events: [] }])).flat()
  assert.match(classify(unexplained).reason, /does not explain/)
})

test('the suspects list matches the real sample specs', () => {
  for (const suspect of SUSPECTS) {
    const text = readFileSync(new URL(`../sample/${suspect.file}`, import.meta.url), 'utf8')
    for (const title of suspect.tests) assert.ok(text.includes(`'${title}'`), `${suspect.file} should contain "${title}"`)
  }
})
