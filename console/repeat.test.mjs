import test from 'node:test'
import assert from 'node:assert/strict'
import { InputError } from './input-error.mjs'
import { REPEAT_LIMITS, parseRepetitions, repeatRuns, summarizeRuns } from './repeat.mjs'

const run = (status, tests = [{ test: 'a', status: status === 'passed' ? 'passed' : 'failed' }]) => ({ status, tests })

test('repetitions must be a whole number inside the limits', () => {
  assert.equal(parseRepetitions(REPEAT_LIMITS.min), REPEAT_LIMITS.min)
  assert.equal(parseRepetitions(REPEAT_LIMITS.max), REPEAT_LIMITS.max)
  for (const value of [0, 2, REPEAT_LIMITS.max + 1, 5.5, '5', null, undefined, NaN]) assert.throws(() => parseRepetitions(value), InputError, String(value))
})

test('five passes are a steady pass, and the sentence does not promise it never fails', () => {
  const summary = summarizeRuns(Array.from({ length: 5 }, () => run('passed')))
  assert.equal(summary.verdict, 'steady-pass')
  assert.match(summary.sentence, /all 5 runs/)
  assert.match(summary.sentence, /cannot show it never fails/)
  assert.deepEqual(summary.cleanRunChance, { runs: 5, clean: 5, percent: 100 })
  assert.deepEqual(summary.tests, [{ test: 'a', attempts: 5, passed: 5, failed: 0, passPercent: 100, label: 'none seen' }])
})

test('failing in every run is a steady failure, not flaky', () => {
  const summary = summarizeRuns(Array.from({ length: 4 }, () => run('failed')))
  assert.equal(summary.verdict, 'steady-failure')
  assert.equal(summary.tests[0].label, 'every time')
})

test('a mix of passes and failures is flaky, with real counts and a frequency label', () => {
  const summary = summarizeRuns([run('passed'), run('failed'), run('passed'), run('passed'), run('passed')])
  assert.equal(summary.verdict, 'flaky')
  assert.match(summary.sentence, /passed in 4 runs and failed in 1 of 5/)
  assert.equal(summary.tests[0].label, 'frequent')
  assert.equal(summary.cleanRunChance.percent, 80)
})

test('runs that could not finish are not counted, and too few finished runs is not sure', () => {
  const summary = summarizeRuns([run('passed'), run('passed'), { status: 'error', error: 'Chrome missing', tests: [] }])
  assert.equal(summary.verdict, 'inconclusive')
  assert.equal(summary.errors, 1)
  assert.equal(summary.completed, 2)
  assert.match(summary.sentence, /Only 2 of 3 runs finished/)
  assert.equal(summarizeRuns([]).verdict, 'inconclusive')
})

test('runs are spaced out, each is saved as it finishes, and a stop ends the loop between runs', async () => {
  const saved = []
  const controller = new AbortController()
  const runs = await repeatRuns({
    count: 5, gapMs: 1, signal: controller.signal,
    runOnce: async n => {
      if (n === 3) controller.abort()
      return run('passed')
    },
    onRun: (finished, all) => saved.push([finished.n, all.length])
  })
  assert.deepEqual(saved, [[1, 1], [2, 2], [3, 3]])
  assert.equal(runs.length, 3)
  assert.ok(runs.every(item => item.startedAt && item.finishedAt))
})
