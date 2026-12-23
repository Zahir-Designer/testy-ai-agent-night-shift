// Repeating one test file and saying, in plain words, how steady it is. Only counts what was recorded.
import { cleanRunChance, combineRounds } from '../crew/measures.mjs'
import { sleep } from '../crew/sleep.mjs'
import { InputError } from './input-error.mjs'

// Limits are settings, not numbers buried in code.
export const REPEAT_LIMITS = { min: 3, max: 20, defaultRuns: 5, gapMs: 2000 }

export function parseRepetitions(value) {
  const { min, max } = REPEAT_LIMITS
  if (!Number.isInteger(value) || value < min || value > max) throw new InputError(`Choose how many times to repeat the test: a whole number from ${min} to ${max}.`)
  return value
}

const isError = run => run.status === 'error'

// Runs that finished with a verdict: an error means the run itself could not be measured.
export const completedRuns = runs => runs.filter(run => !isError(run))

const passedCount = test => (test.status === 'passed' ? 1 : 0)

function testRows(completed) {
  const perRun = completed.map(run => run.tests.map(test => ({ setup: 'repeat', test: test.test, attempts: 1, passed: passedCount(test), failed: 1 - passedCount(test) })))
  return combineRounds(perRun)
}

function verdictOf({ completed, failedRuns }) {
  if (completed < REPEAT_LIMITS.min) return 'inconclusive'
  if (failedRuns === 0) return 'steady-pass'
  return failedRuns === completed ? 'steady-failure' : 'flaky'
}

// One sentence per verdict. It never says "fixed" or "always": it says what was seen, and in how many runs.
const SENTENCES = {
  'steady-pass': ({ completed }) => `It passed in all ${completed} runs. That is good news, but ${completed} runs cannot show it never fails.`,
  'steady-failure': ({ completed }) => `It failed in all ${completed} runs. A test that fails every time is not flaky: either the test or the site is wrong.`,
  flaky: ({ completed, failedRuns }) => `It passed in ${completed - failedRuns} runs and failed in ${failedRuns} of ${completed}. That is flaky: the result changes although nothing was changed.`,
  inconclusive: ({ runs, completed }) => `TESTY cannot say. Only ${completed} of ${runs} runs finished, and at least ${REPEAT_LIMITS.min} are needed.`
}

export const VERDICT_TITLES = {
  'steady-pass': 'Steady pass', 'steady-failure': 'Steady failure', flaky: 'Flaky', inconclusive: 'Not sure'
}

// `runs` are the saved runs, each `{ status: 'passed' | 'failed' | 'error', tests: [{ test, status }] }`.
export function summarizeRuns(runs) {
  const completed = completedRuns(runs)
  const failedRuns = completed.filter(run => run.status === 'failed').length
  const counts = { runs: runs.length, completed: completed.length, failedRuns, errors: runs.length - completed.length }
  const verdict = runs.length === 0 ? 'inconclusive' : verdictOf(counts)
  return {
    ...counts,
    verdict,
    title: VERDICT_TITLES[verdict],
    sentence: SENTENCES[verdict](counts),
    tests: testRows(completed).map(({ setup, ...row }) => row),
    cleanRunChance: cleanRunChance(completed.map(run => ({ clean: run.status === 'passed' })))
  }
}

// Runs `runOnce` `count` times with a pause between runs, so a site is never hit in a burst.
// `onRun` is told about each finished run and saves it; a stop request ends the loop between runs.
export async function repeatRuns({ count, gapMs = REPEAT_LIMITS.gapMs, signal, runOnce, onRun }) {
  const runs = []
  for (let n = 1; n <= count && !signal?.aborted; n++) {
    if (n > 1) await sleep(gapMs, signal)
    if (signal?.aborted) break
    const run = { n, startedAt: new Date().toISOString(), ...await runOnce(n) }
    run.finishedAt = new Date().toISOString()
    runs.push(run)
    await onRun(run, runs)
  }
  return runs
}
