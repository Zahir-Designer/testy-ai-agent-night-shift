import test from 'node:test'
import assert from 'node:assert/strict'
import { beforeCounts, countsOf, problemLook } from './problem-look.js'

const counts = [{ setup: 'alone', test: 'a', attempts: 4, passed: 3, failed: 1 }, { setup: 'together', test: 'a', attempts: 6, passed: 2, failed: 4 }]
const problem = (extra = {}) => ({ measured: true, cause: 'early-check', counts, patch: null, pullRequest: null, ...extra })

test('only a verified repair is called repaired, and an app bug is never one', () => {
  assert.deepEqual(problemLook(problem({ patch: { verdict: 'verified' } })), ['Repaired and proved', 'good'])
  assert.deepEqual(problemLook(problem({ patch: { verdict: 'rejected' } })), ['Repair rejected', 'bad'])
  assert.deepEqual(problemLook(problem({ patch: { verdict: 'not-verified' } })), ['Repair not proved yet', 'warn'])
  assert.deepEqual(problemLook(problem({ cause: 'app-bug', patch: { verdict: 'verified' } })), ['App bug', 'bug'])
})

test('a test with no repair, no measurement or no failure says exactly that', () => {
  assert.deepEqual(problemLook(problem()), ['Not repaired yet', 'warn'])
  assert.deepEqual(problemLook({ measured: false }), ['Not measured yet', 'idle'])
  assert.deepEqual(problemLook(problem({ cause: 'inconclusive' })), ['Not sure', 'unsure'])
  assert.deepEqual(problemLook(problem({ cause: 'inconclusive', counts: [{ attempts: 3, passed: 3, failed: 0 }] })), ['No failure seen', 'good'])
})

test('the strip counts repairs, app bugs and merged pull requests from the same words', () => {
  const problems = [problem({ patch: { verdict: 'verified' } }), problem({ cause: 'app-bug' }), problem({ patch: { verdict: 'rejected' }, pullRequest: { state: 'MERGED' } }), { measured: false }]
  assert.deepEqual(countsOf(problems), { repaired: 1, appBugs: 1, merged: 1 })
})

test('the before bar adds up every attempt, and is empty when nothing was measured', () => {
  assert.deepEqual(beforeCounts(problem()), { passed: 5, total: 10 })
  assert.equal(beforeCounts(problem({ counts: [] })), null)
  assert.equal(beforeCounts({ measured: false }), null)
})
