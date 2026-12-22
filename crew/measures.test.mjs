import test from 'node:test'
import assert from 'node:assert/strict'
import { attentionRank, cleanRunChance, combineRounds, labelFor, measure, wholeFileRuns } from './measures.mjs'

const counts = (attempts, failed) => ({ attempts, failed })

test('a label comes from the share of failed attempts: none seen, occasional, frequent or every time', () => {
  assert.equal(labelFor(counts(18, 0)), 'none seen')
  assert.equal(labelFor(counts(18, 1)), 'occasional')
  assert.equal(labelFor(counts(18, 3)), 'frequent')
  assert.equal(labelFor(counts(18, 18)), 'every time')
  assert.equal(labelFor(counts(0, 0)), 'not measured')
})

test('exactly 10% of attempts is frequent and just under it is occasional', () => {
  assert.equal(labelFor(counts(10, 1)), 'frequent')
  assert.equal(labelFor(counts(30, 3)), 'frequent')
  assert.equal(labelFor(counts(20, 2)), 'frequent')
  assert.equal(labelFor(counts(21, 2)), 'occasional')
  assert.equal(labelFor(counts(100, 9)), 'occasional')
})

test('a test that fails every attempt is "every time", even with a single attempt', () => {
  assert.equal(labelFor(counts(1, 1)), 'every time')
  assert.equal(measure({ setup: 'alone', test: 't', attempts: 3, passed: 0, failed: 3 }).label, 'every time')
})

test('a measurement carries counts, pass rate and label together', () => {
  assert.deepEqual(measure({ setup: 'alone', test: 't', attempts: 18, passed: 17, failed: 1 }), { setup: 'alone', test: 't', attempts: 18, passed: 17, failed: 1, passPercent: 94.4, label: 'occasional' })
  assert.equal(measure({ setup: 'alone', test: 't', attempts: 0, passed: 0, failed: 0 }).passPercent, null)
})

test('attempts are added up over every completed round, alone and together kept apart', () => {
  const roundOne = [{ setup: 'alone', test: 'a', attempts: 3, passed: 3, failed: 0 }, { setup: 'together', test: 'a', attempts: 3, passed: 2, failed: 1 }]
  const roundTwo = [{ setup: 'alone', test: 'a', attempts: 3, passed: 3, failed: 0 }, { setup: 'together', test: 'a', attempts: 3, passed: 3, failed: 0 }]
  const merged = combineRounds([roundOne, roundTwo])
  assert.deepEqual(merged.map(row => [row.setup, row.attempts, row.passed, row.failed, row.label]), [['alone', 6, 6, 0, 'none seen'], ['together', 6, 5, 1, 'frequent']])
  assert.deepEqual(combineRounds([]), [])
})

const row = (patrol, repetition, setup, status) => ({ patrol, repetition, setup, status, seed: repetition })

test('whole-file runs are the together runs, or the only test of a one-test file', () => {
  const rows = [row(1, 1, 'alone', 'passed'), row(1, 1, 'together', 'passed'), row(1, 1, 'together', 'failed'), row(1, 2, 'together', 'passed'), row(1, 2, 'together', 'passed')]
  assert.deepEqual(wholeFileRuns(rows, 2).map(run => run.clean), [false, true])
  assert.deepEqual(wholeFileRuns([row(1, 1, 'alone', 'passed'), row(1, 2, 'alone', 'failed')], 1).map(run => run.clean), [true, false])
  assert.deepEqual(wholeFileRuns([row(1, 1, 'alone', 'passed')], 2), [], 'a single test alone is not a whole-file run of a larger file')
})

test('the clean run chance is the share of whole-file runs in which every test passed', () => {
  assert.deepEqual(cleanRunChance([{ clean: true }, { clean: false }, { clean: false }, { clean: true }]), { runs: 4, clean: 2, percent: 50 })
  assert.deepEqual(cleanRunChance([]), { runs: 0, clean: 0, percent: null })
})

test('app bugs rank first, then frequent (and every-time) tests, then occasional, then the rest', () => {
  const rows = label => [{ label }]
  assert.equal(attentionRank('app-bug', rows('every time')), 0)
  assert.equal(attentionRank('shared-data', rows('frequent')), 1)
  assert.equal(attentionRank('early-check', [...rows('occasional'), ...rows('frequent')]), 1)
  assert.equal(attentionRank('early-check', rows('occasional')), 2)
  assert.equal(attentionRank('inconclusive', rows('none seen')), 3)
  assert.equal(attentionRank(undefined, []), 3)
})
