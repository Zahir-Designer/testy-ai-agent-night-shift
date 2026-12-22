import test from 'node:test'
import assert from 'node:assert/strict'
import { summarize } from './morning-summary.mjs'

const proved = { measured: true, cause: 'shared-data', patch: { verdict: 'verified' } }
const appBug = { measured: true, cause: 'app-bug', patch: null }
const base = { problems: [], gateStatus: null, workingMs: 600_000, interruptions: 0, failures: 0 }

test('the summary counts real results and ends with the unattended time', () => {
  const summary = summarize({ ...base, problems: [proved, { ...proved, cause: 'early-check' }, appBug], gateStatus: 'passed' })
  assert.deepEqual(summary, ['2 tests repaired and proved.', '1 app bug needs you.', 'SonarQube passed.', 'Worked alone for 10 min 00 s.'])
})

test('rejected repairs, unexplained tests, interruptions and failures are each said when there were any', () => {
  const summary = summarize({
    ...base,
    problems: [{ ...proved, patch: { verdict: 'rejected' } }, { measured: true, cause: 'inconclusive', patch: null }, appBug, { ...appBug }],
    gateStatus: 'failed', interruptions: 2, failures: 1
  })
  assert.deepEqual(summary, [
    '1 repair was turned down.', '2 app bugs need you.', '1 test could not be explained yet.',
    '1 thing went wrong.', 'The shift was cut off 2 times.', 'SonarQube failed.', 'Worked alone for 10 min 00 s.'
  ])
})

test('nothing is claimed that was not measured', () => {
  assert.deepEqual(summarize({ ...base, problems: [{ measured: false }, { measured: false }], workingMs: 0 }), ['No test has been measured yet.', 'SonarQube has not been read yet.', 'Worked alone for 0 s.'])
  assert.deepEqual(summarize({ ...base, problems: [proved], gateStatus: 'not-configured' }).slice(1, 2), ['SonarQube is not set up.'])
  assert.deepEqual(summarize({ ...base, problems: [proved], gateStatus: 'unknown' }).slice(1, 2), ['SonarQube has not been read yet.'])
})

test('a single interruption or failure reads correctly, and every sentence starts with a capital letter or a number', () => {
  const summary = summarize({ ...base, problems: [proved], interruptions: 1, failures: 3 })
  assert.ok(summary.includes('The shift was cut off 1 time.'))
  assert.ok(summary.includes('3 things went wrong.'))
  for (const sentence of summary) assert.match(sentence, /^[A-Z0-9]/)
})
