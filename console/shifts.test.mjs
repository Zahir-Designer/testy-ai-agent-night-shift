import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { createStore } from '../crew/store.mjs'
import { buildMorningReport } from './morning.mjs'
import { buildLiveView, parseLog } from './shift-view.mjs'
import { readShift } from './shifts.mjs'
import { startConsole } from './test-support/harness.mjs'

const NOW = Date.parse('2026-12-23T03:00:00Z')
const stamp = minutes => new Date(NOW - 60_000 * minutes).toISOString()

function fakeSpawn() {
  const started = []
  let finish
  const exited = new Promise(done => { finish = done })
  let stopped = 0
  return { started, finish, stopped: () => stopped, spawnShift: ({ args }) => { started.push(args); return { stop: () => { stopped++ }, exited } } }
}

function savedShift(runsDir, id, { status = 'running', patrols = [], alive = false } = {}) {
  const store = createStore(join(runsDir, id))
  store.writeJson('shift.json', { id, createdAt: stamp(30), status, config: { durationMs: 3_600_000, intervalMs: 60_000, maxPatrols: 2, publish: false }, sessions: [{ n: 1, pid: 1, startedAt: stamp(20), lastBeat: stamp(5), endedAt: alive ? undefined : stamp(5), endReason: alive ? undefined : 'interrupted' }], patrols, reusedSteps: 0 })
  if (alive) store.writeJson('shift.lock', { pid: process.pid })
  return store
}

test('a shift starts only after a click, and publishing is never switched on', async () => {
  const spawn = fakeSpawn()
  const site = await startConsole({ deps: { spawnShift: spawn.spawnShift } })
  try {
    assert.equal((await site.call('POST', '/api/shifts', { preset: 'quick' })).status, 400)
    assert.equal((await site.call('POST', '/api/shifts', { preset: 'quick', confirmed: false })).status, 400)
    assert.equal((await site.call('POST', '/api/shifts', { preset: 'quick', confirmed: true, publish: true })).status, 400)
    assert.equal((await site.call('POST', '/api/shifts', { preset: 'nothing', confirmed: true })).status, 400)
    assert.deepEqual(spawn.started, [])
    const started = await site.call('POST', '/api/shifts', { preset: 'quick', confirmed: true })
    assert.equal(started.status, 200)
    assert.equal(spawn.started.length, 1)
    assert.ok(spawn.started[0].includes('--id'))
    assert.ok(!spawn.started[0].includes('--publish'))
    assert.equal((await site.call('POST', '/api/shifts', { preset: 'quick', confirmed: true })).status, 409)
    assert.equal((await site.call('POST', '/api/stop', {})).status, 200)
    assert.equal(spawn.stopped(), 1)
    spawn.finish(0)
  } finally { await site.close() }
})

test('only a stopped or cut-off shift can be resumed, and it resumes under its own id', async () => {
  const spawn = fakeSpawn()
  const site = await startConsole({ deps: { spawnShift: spawn.spawnShift } })
  try {
    savedShift(site.runsDir, 'cut-off')
    savedShift(site.runsDir, 'done', { status: 'finished' })
    assert.equal((await site.call('POST', '/api/shifts', { resumeId: 'done', confirmed: true })).status, 400)
    assert.equal((await site.call('POST', '/api/shifts', { resumeId: 'missing', confirmed: true })).status, 404)
    assert.equal((await site.call('POST', '/api/shifts', { resumeId: '../x', confirmed: true })).status, 404)
    assert.equal((await site.call('POST', '/api/shifts', { resumeId: 'cut-off', confirmed: true })).status, 200)
    assert.deepEqual(spawn.started, [['--resume', 'cut-off']])
    spawn.finish(0)
  } finally { await site.close() }
})

test('a shift whose process is gone is shown as cut off, not as running', async () => {
  const site = await startConsole()
  try {
    savedShift(site.runsDir, 'gone')
    savedShift(site.runsDir, 'live', { alive: true })
    const shifts = Object.fromEntries((await site.call('GET', '/api/overview')).json().shifts.map(shift => [shift.id, shift.status]))
    assert.deepEqual(shifts, { gone: 'interrupted', live: 'running' })
    const detail = (await site.call('GET', '/api/shifts/gone')).json()
    assert.match(detail.live.activity, /cut off/)
  } finally { await site.close() }
})

test('the live view marks a stage done only when the saved checkpoint says so', async () => {
  const site = await startConsole()
  try {
    const store = savedShift(site.runsDir, 'now', { alive: true, patrols: [{ n: 1, startedAt: stamp(10) }] })
    store.writeJson('patrols/p001/checkpoint.json', { completedNodeIds: ['investigator'] })
    store.writeJson('patrols/p001/investigator.json', { 'shared-claim': { cause: 'shared-data' }, 'app-bug': { cause: 'app-bug' } })
    store.append('night-shift.log', `${stamp(9)} [Investigator ] shared-claim: shared-data. Every test passed alone.\n${stamp(8)} [Fixer        ] Asking Tirion\n`)
    const live = buildLiveView(readShift(site.runsDir, 'now'), NOW)
    assert.deepEqual(live.stages.map(stage => [stage.id, stage.state]), [['investigator', 'done'], ['fixer', 'working'], ['verifier', 'waiting'], ['publisher', 'waiting'], ['gatekeeper', 'waiting']])
    assert.equal(live.stages[0].result, 'Looked at 2 tests: 1 shared data, 1 app bug.')
    assert.deepEqual(live.stages.slice(1).map(stage => stage.result), [null, null, null, null], 'a stage that has not finished has no result yet')
    assert.equal(live.activity, 'Asking Tirion')
    assert.equal(live.publishing, false)
    assert.equal(live.log.length, 2)
    assert.ok(live.elapsed.workingMs > 0)
  } finally { await site.close() }
})

test('a finished stage reports its result in plain words, with no test ids, settings or flags', async () => {
  const site = await startConsole()
  try {
    const store = savedShift(site.runsDir, 'words', { status: 'finished', patrols: [{ n: 1, startedAt: stamp(10), endedAt: stamp(2) }] })
    store.writeJson('patrols/p001/investigator.json', { 'shared-claim': { cause: 'shared-data' }, 'early-check': { cause: 'early-check' }, 'app-bug': { cause: 'app-bug' } })
    store.writeJson('patrols/p001/fixer.json', { 'shared-claim': { status: 'patched', patchId: 'c0001-shared-claim' }, 'early-check': { status: 'needs-human', reason: 'Tirion is not configured (TESTY_TIRION_BIN is not set).' }, 'app-bug': { status: 'not-repaired', cause: 'app-bug', reason: 'x' } })
    store.writeJson('patrols/p001/verifier.json', { 'shared-claim': { patchId: 'c0001-shared-claim', status: 'verified' } })
    store.writeJson('publish/state.json', { on: false, reason: 'Publishing is off: TESTY_GITHUB_REPO is not set and this shift was not started with --publish.', patrol: 1 })
    store.writeJson('patrols/p001/gatekeeper.json', { gate: { status: 'passed', reason: 'SonarQube Cloud quality gate reports OK.' }, pullRequests: {}, patches: {} })
    store.append('night-shift.log', `${stamp(5)} [Verifier    ] c0001-shared-claim: verified\n${stamp(4)} [Gatekeeper  ] Quality gate passed. SonarQube Cloud quality gate reports OK.\n`)
    const results = buildLiveView(readShift(site.runsDir, 'words'), NOW).stages.map(stage => stage.result)
    assert.deepEqual(results, [
      'Looked at 3 tests: 1 shared data, 1 checked too early, 1 app bug.',
      'Tirion repaired 1 test. 1 app bug left for you. 1 test not repaired yet.',
      '1 repair proved.',
      'Publishing is off, so nothing was pushed.',
      'SonarQube passed.'
    ])
    for (const result of results) assert.doesNotMatch(result, /c000\d|TESTY_|--|: verified|app-bug: app-bug/)
  } finally { await site.close() }
})

test('Omega bookkeeping lines are marked technical, and the log keeps recent lines of both kinds', async () => {
  const site = await startConsole()
  try {
    const store = savedShift(site.runsDir, 'noisy', { alive: true, patrols: [{ n: 1, startedAt: stamp(10) }] })
    const lines = [`${stamp(9)} [Shift       ] Omega workflow.step.started \u00b7 investigator`, `${stamp(8)} [Investigator ] Looking at the first test`]
    for (let n = 0; n < 400; n++) lines.push(`${stamp(7)} [Shift       ] Omega workflow.step.finished \u00b7 fixer`)
    lines.push(`${stamp(1)} [Shift       ] Round 1 has started`)
    store.append('night-shift.log', `${lines.join('\n')}\n`)
    const { log } = buildLiveView(readShift(site.runsDir, 'noisy'), NOW)
    assert.ok(log.length <= 600)
    assert.ok(log.some(entry => entry.message === 'Looking at the first test' && !entry.technical), 'a plain line is not pushed out by technical ones')
    assert.equal(log.at(-1).technical, false)
    assert.ok(log.filter(entry => entry.technical).every(entry => entry.message.startsWith('Omega workflow.')))
  } finally { await site.close() }
})

test('a log line is read in one pass, so a long odd line cannot stall the screen', () => {
  const started = performance.now()
  assert.deepEqual(parseLog(`2026-12-23T01:00:00.000Z [${' '.repeat(40_000)}`), [])
  assert.deepEqual(parseLog(`2026-12-23T01:00:00.000Z [Verifier    ] ${'x ]'.repeat(10_000)}`).map(entry => entry.role), ['Verifier'])
  assert.ok(performance.now() - started < 200, 'reading the odd lines was slow')
  assert.deepEqual(parseLog('2026-12-23T01:00:00.000Z [Investigator ] hello\nnot a log line'), [{ at: '2026-12-23T01:00:00.000Z', role: 'Investigator', message: 'hello' }])
})

test('the morning report shows saved counts and code, and shows missing pieces as missing', async () => {
  const site = await startConsole()
  try {
    const store = savedShift(site.runsDir, 'morning', { status: 'finished', patrols: [{ n: 1, startedAt: stamp(20), endedAt: stamp(10) }] })
    const counts = [{ setup: 'alone', test: 'reject', attempts: 6, passed: 6, failed: 0, passPercent: 100, label: 'none seen' }, { setup: 'together', test: 'reject', attempts: 6, passed: 2, failed: 4, passPercent: 33.3, label: 'frequent' }]
    store.writeJson('steps/p001/investigator/shared-claim.json', { value: { cause: 'shared-data', reason: 'Reject found claim 1 already approved.', counts, failingLines: [19], round: 1, startedAt: stamp(19), finishedAt: stamp(11), conditions: { browser: 'chromium 1' }, cleanRuns: [{ clean: false }, { clean: true }] } })
    store.writeText('patches/c0001-shared-claim.diff', 'diff --git a/sample/x b/sample/x\n--- a/sample/x\n+++ b/sample/x\n@@ -1,2 +1,2 @@\n keep\n-let shared\n+let own\n')
    store.writeJson('patches/c0001-shared-claim.json', { id: 'c0001-shared-claim', file: 'sample/shared-claim.spec.mjs' })
    store.writeJson('patches/c0001-shared-claim.status.json', { status: 'verified', fixed: { passed: 20, total: 20 }, broken: { caught: 5, total: 5 } })
    store.writeText('morning-report.md', '# Morning report\n\n## What needs you\n1. shared-claim.spec.mjs: review the patch.\n\n## What went wrong\n- Nothing failed so far.\n')
    const report = (await site.call('GET', '/api/shifts/morning')).json().morning
    const shared = report.problems.find(problem => problem.id === 'shared-claim')
    assert.equal(report.problems[0].id, 'shared-claim', 'the problem that needs you comes first')
    assert.deepEqual(shared.counts[1], { setup: 'together', test: 'reject', attempts: 6, passed: 2, failed: 4, passPercent: 33.3, label: 'frequent' })
    assert.deepEqual(shared.lines, [19])
    assert.deepEqual(shared.patch.before, ['keep', 'let shared'])
    assert.deepEqual(shared.patch.after, ['keep', 'let own'])
    assert.deepEqual([shared.patch.fixedRuns, shared.patch.brokenAppCaught], [{ passed: 20, total: 20 }, { caught: 5, total: 5 }])
    assert.deepEqual(shared.cleanRunChance, { before: { runs: 2, clean: 1, percent: 50 }, after: { runs: 20, clean: 20, percent: 100 } })
    assert.equal(shared.sonar.status, 'unknown')
    assert.equal(shared.pullRequest, null)
    assert.equal(shared.need, 'review the patch.')
    const unmeasured = report.problems.find(problem => problem.id === 'early-check')
    assert.deepEqual([unmeasured.measured, unmeasured.counts], [false, undefined])
    assert.deepEqual(report.wentWrong, [])
    assert.match(report.sampleNote, /on purpose/)
    assert.equal(report.summary[0], '1 test repaired and proved.')
    assert.ok(report.summary.includes('The shift was cut off 1 time.'), 'the interruption is in the summary')
    assert.match(report.summary.at(-1), /^Worked alone for 15 min/)
    store.writeJson('patrols/p001/fixer.json', { 'early-check': { status: 'needs-human', reason: 'Tirion is not configured.' } })
    assert.ok(buildMorningReport(readShift(site.runsDir, 'morning'), NOW).summary.includes('1 thing went wrong.'), 'a failure is in the summary')
  } finally { await site.close() }
})

test('a shift that does not exist, or is still empty, gives no invented report', async () => {
  const site = await startConsole()
  try {
    savedShift(site.runsDir, 'empty')
    const report = buildMorningReport(readShift(site.runsDir, 'empty'), NOW)
    assert.equal(report.hasReport, false)
    assert.ok(report.problems.every(problem => problem.measured === false))
    assert.equal(report.roundsFinished, 0)
  } finally { await site.close() }
})
