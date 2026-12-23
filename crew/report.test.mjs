import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { renderReport } from './report.mjs'
import { createStore } from './store.mjs'

const NOW = Date.parse('2026-12-23T08:00:00Z')
const row = (setup, test, attempts, failed) => ({ setup, test, attempts, passed: attempts - failed, failed })
const SHARED = { claimId: 1, action: 'approve', seenStatus: 'Approved', changedBy: 'approve it', suffered: 'reject it' }

const finding = (round, cause, extra) => ({
  cause, reason: `${cause} reason.`, round, seeds: [1], failures: [], failingLines: [], errors: 0, attempts: 3,
  startedAt: `2026-12-23T0${round}:00:00.000Z`, finishedAt: `2026-12-23T0${round}:10:00.000Z`,
  conditions: { appFixture: 'abc123abc123', browser: 'chromium', seeds: '1-3', appVariant: 'normal', runner: 'one worker' },
  ...extra
})

function writeFinding(store, round, suspect, value) {
  store.writeJson(`steps/p00${round}/investigator/${suspect}.json`, { key: `p00${round}/investigator/${suspect}`, value })
}

// Three suspects in three rounds; the third round never finished, so none of its numbers may appear.
function buildShift(store) {
  const rounds = [1, 2, 3].map(n => ({ n, ...(n < 3 ? { endedAt: `2026-12-23T0${n}:30:00Z`, status: 'complete' } : {}) }))
  const state = { id: 'unit', status: 'finished', config: { durationMs: 3_600_000, maxPatrols: null }, reusedSteps: 0, patrols: rounds, sessions: [{ n: 1, startedAt: '2026-12-23T01:00:00Z', endedAt: '2026-12-23T02:00:00Z', endReason: 'finished' }] }
  writeFinding(store, 1, 'shared-claim', finding(1, 'early-check', { counts: [row('alone', 'approve it', 6, 0), row('together', 'reject it', 6, 1)], cleanRuns: [{ clean: true }, { clean: false }, { clean: true }] }))
  writeFinding(store, 2, 'shared-claim', finding(2, 'shared-data', { counts: [row('alone', 'approve it', 6, 0), row('together', 'reject it', 6, 3)], cleanRuns: [{ clean: false }, { clean: false }, { clean: true }], sharedRecord: SHARED, causeChange: { fromRound: 1, from: 'early-check', to: 'shared-data' } }))
  writeFinding(store, 3, 'shared-claim', finding(3, 'shared-data', { counts: [row('alone', 'approve it', 50, 50)], cleanRuns: [] }))
  writeFinding(store, 1, 'early-check', finding(1, 'early-check', { counts: [row('alone', 'only one', 10, 1)], cleanRuns: [{ clean: true }, { clean: false }] }))
  writeFinding(store, 2, 'early-check', finding(2, 'early-check', { counts: [row('alone', 'only one', 10, 0)], cleanRuns: [{ clean: true }, { clean: true }] }))
  writeFinding(store, 1, 'app-bug', finding(1, 'app-bug', { counts: [row('alone', 'reject works', 3, 3), row('alone', 'approve works', 3, 0)], cleanRuns: [{ clean: false }, { clean: false }, { clean: false }] }))
  writeFinding(store, 2, 'app-bug', finding(2, 'app-bug', { counts: [row('alone', 'reject works', 3, 3), row('alone', 'approve works', 3, 0)], cleanRuns: [{ clean: false }] }))
  const waiting = { status: 'needs-human', reason: 'Tirion is not configured.' }
  store.writeJson('patrols/p002/fixer.json', { 'shared-claim': waiting, 'early-check': waiting })
  store.writeJson('patches/c0001-shared-claim.json', { id: 'c0001-shared-claim', suspect: 'shared-claim', patrol: 2, file: 'sample/shared-claim.spec.mjs' })
  store.writeText('patches/c0001-shared-claim.diff', '@@ -1 +1 @@\n-a\n+b\n')
  store.writeJson('patches/c0001-shared-claim.status.json', { status: 'verified', reasons: [], fixed: { passed: 20, total: 20 }, broken: { caught: 3, total: 3 } })
  return state
}

function inReport(body) {
  const dir = mkdtempSync(join(tmpdir(), 'testy-report-test-'))
  try {
    const store = createStore(dir)
    return body(renderReport(store, buildShift(store), NOW))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const section = (report, file) => report.split('### ').find(part => part.startsWith(file))

test('"What needs you" lists app bugs first, then frequent, then occasional', () => inReport(report => {
  const needs = report.slice(report.indexOf('## What needs you'), report.indexOf('## Time'))
  const order = ['app-bug.spec.mjs', 'shared-claim.spec.mjs', 'early-check.spec.mjs'].map(file => needs.indexOf(file))
  assert.ok(order[0] > -1 && order[0] < order[1] && order[1] < order[2], needs)
}))

test('every finding starts with one "In plain words" sentence before its evidence', () => inReport(report => {
  for (const file of ['shared-claim.spec.mjs', 'early-check.spec.mjs', 'app-bug.spec.mjs']) {
    const lines = section(report, file).split('\n')
    assert.match(lines[2], /^\*\*In plain words:\*\* [A-Z"].*\.$/, file)
    assert.match(lines[4], /^\*\*Cause: /, 'the detailed evidence follows the sentence')
  }
  assert.match(section(report, 'shared-claim.spec.mjs'), /In plain words:\*\* "reject it" sometimes fails \(4 of 12 runs\) when "approve it" has already changed the same record\./)
}))

test('each test shows its pass rate, a label and the attempts, counted over completed rounds only', () => inReport(report => {
  assert.match(report, /- Alone, "reject works": passed 0 of 6 attempts \(0%\): \*\*every time\*\* \(6 failures in 6 attempts\)\./)
  assert.match(report, /- Together, "reject it": passed 8 of 12 attempts \(66\.7%\): \*\*frequent\*\* \(4 failures in 12 attempts\)\./)
  assert.match(report, /- Alone, "only one": passed 19 of 20 attempts \(95%\): \*\*occasional\*\* \(1 failure in 20 attempts\)\./)
  assert.match(report, /- Alone, "approve it": passed 12 of 12 attempts \(100%\): \*\*none seen\*\* \(0 failures in 12 attempts\)\./)
  assert.ok(!report.includes('50 attempts'), 'the unfinished third round is not counted')
}))

test('the clean run chance is shown before the repair and after it', () => inReport(report => {
  assert.match(section(report, 'shared-claim.spec.mjs'), /- Clean run chance before the repair: 3 of 6 whole-file runs had every test pass \(50%\)\.\n- Clean run chance after the repair: 20 of 20 proof runs had every test pass \(100%\)\./)
  assert.match(section(report, 'app-bug.spec.mjs'), /before the repair: 0 of 4 whole-file runs had every test pass \(0%\)\.\n- Clean run chance after the repair: not measured/)
}))

test('shared data names the test that changed the record and the test that suffered, apart', () => inReport(report => {
  assert.match(report, /- Test that changed the record: "approve it" \(it approved claim #1\)\./)
  assert.match(report, /- Test that suffered: "reject it" \(it found claim #1 already Approved\)\./)
}))

test('a change of cause between rounds is shown in the report', () => inReport(report => {
  assert.match(section(report, 'shared-claim.spec.mjs'), /- Round 2 reached a different cause than round 1: it changed from early-check to shared-data\./)
  assert.ok(!section(report, 'app-bug.spec.mjs').includes('different cause'))
}))

test('the report opens with one friendly line that is true for this shift, and the numbers come right after it', () => inReport(report => {
  const lines = report.split('\n')
  assert.equal(lines[0], '# Morning report: shift unit')
  assert.equal(lines[2], 'TESTY found a real bug in your app. It needs a person, and it is listed first below.')
  assert.match(lines[4], /^Tirion has proposed 1 patch; 1 passed verification/)
  assert.equal(lines[6], '## What needs you')
}))
