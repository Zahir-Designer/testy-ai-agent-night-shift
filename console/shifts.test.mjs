import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { createStore } from '../crew/store.mjs'
import { buildMorningReport } from './morning.mjs'
import { buildLiveView } from './shift-view.mjs'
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
    store.append('night-shift.log', `${stamp(9)} [Investigator ] shared-claim: shared-data. Every test passed alone.\n${stamp(8)} [Fixer        ] Asking Tirion\n`)
    const live = buildLiveView(readShift(site.runsDir, 'now'), NOW)
    assert.deepEqual(live.stages.map(stage => [stage.id, stage.state]), [['investigator', 'done'], ['fixer', 'working'], ['verifier', 'waiting'], ['publisher', 'waiting'], ['gatekeeper', 'waiting']])
    assert.match(live.stages[0].latest.message, /shared-data/)
    assert.equal(live.activity, 'Asking Tirion')
    assert.equal(live.publishing, false)
    assert.equal(live.log.length, 2)
    assert.ok(live.elapsed.workingMs > 0)
  } finally { await site.close() }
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
