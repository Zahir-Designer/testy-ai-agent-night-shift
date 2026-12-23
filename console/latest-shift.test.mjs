import test from 'node:test'
import assert from 'node:assert/strict'
import { latestShiftReader, parseTirionCost } from './latest-shift.mjs'
import { NOW, savedShift, stamp } from './shift-fixture.mjs'
import { startConsole } from './test-support/harness.mjs'

const round = n => ({ n, startedAt: stamp(20 - n), endedAt: stamp(10 - n) })
const rows = attempts => [
  { setup: 'alone', test: 'reject', attempts, passed: attempts, failed: 0 },
  { setup: 'together', test: 'reject', attempts, passed: attempts - 1, failed: 1 }
]
const completed = (input, output, cost) => `tirion: completed in 12s, 5 tool calls, 2 files, claude-sonnet-5-5, ${input} input and ${output} output tokens, ${cost}, session sess_1`

function saveCall(store, key, { durationMs = 12_000, error = completed('116,615', '891', '$0.07') } = {}) {
  store.writeJson(`tirion/${key}.started.json`, { suspect: 'shared-claim' })
  store.writeJson(`tirion/${key}.result.json`, { status: 'succeeded', durationMs, error })
}

function measuredShift(runsDir, id = 'newest') {
  const store = savedShift(runsDir, id, { status: 'finished', patrols: [round(1), round(2)], config: { intervalMs: 900_000, durationMs: 23_400_000, maxTirionCalls: 6 } })
  store.writeJson('steps/p001/investigator/shared-claim.json', { value: { cause: 'shared-data', counts: rows(6), round: 1 } })
  store.writeJson('steps/p002/investigator/shared-claim.json', { value: { cause: 'shared-data', counts: rows(6), round: 2 } })
  store.writeJson('steps/p001/investigator/app-bug.json', { value: { cause: 'app-bug', counts: [{ setup: 'alone', test: 'approve', attempts: 3, passed: 3, failed: 0 }], round: 1 } })
  store.writeJson('patches/c0001-shared-claim.json', { id: 'c0001-shared-claim', file: 'sample/shared-claim.spec.mjs' })
  store.writeJson('patches/c0001-shared-claim.status.json', { status: 'verified', fixed: { passed: 20, total: 20 } })
  store.writeJson('publish/c0001-shared-claim.json', { suspect: 'shared-claim', findingId: 'c0001-shared-claim', branch: 'testy/x', pushedAt: stamp(3), committedAt: stamp(4), pullRequest: { number: 7, state: 'OPEN', url: 'https://github.com/o/r/pull/7' } })
  return store
}

test('there is no latest shift when nothing has run', async () => {
  const site = await startConsole()
  try {
    assert.equal((await site.call('GET', '/api/overview')).json().latest, null)
  } finally { await site.close() }
})

test('the newest shift is summed up from what was saved, and nothing else', async () => {
  const site = await startConsole()
  try {
    savedShift(site.runsDir, 'older', { status: 'finished', createdMinutesAgo: 600 })
    const store = measuredShift(site.runsDir)
    saveCall(store, 'c0001-shared-claim')
    saveCall(store, 'c0002-app-bug', { durationMs: 8_000, error: completed('93,989', '986', '$0.06') })
    const { latest } = (await site.call('GET', '/api/overview')).json()
    assert.deepEqual(latest, {
      id: 'newest', status: 'finished', title: 'Sample app, long shift', roundsFinished: 2, intervalMs: 900_000,
      testRuns: 27, workingMs: 15 * 60_000, budgetMs: 23_400_000, repaired: 1, appBugs: 1, pullRequests: 1,
      tirion: { calls: 2, limit: 6, durationsMs: [12_000, 8_000], costUsd: 0.13, inputTokens: 210_604 }
    })
  } finally { await site.close() }
})

test('one Tirion call without a cost line makes the total unknown, never a partial sum', async () => {
  const site = await startConsole()
  try {
    const store = measuredShift(site.runsDir)
    saveCall(store, 'c0001-shared-claim')
    saveCall(store, 'c0002-app-bug', { error: 'tirion: session sess_2\ntirion: failed' })
    const { tirion } = (await site.call('GET', '/api/overview')).json().latest
    assert.deepEqual([tirion.calls, tirion.costUsd, tirion.inputTokens], [2, null, null])
  } finally { await site.close() }
})

test('with no Tirion call the cost is zero, not unknown', async () => {
  const site = await startConsole()
  try {
    measuredShift(site.runsDir)
    const { tirion } = (await site.call('GET', '/api/overview')).json().latest
    assert.deepEqual(tirion, { calls: 0, limit: 6, durationsMs: [], costUsd: 0, inputTokens: 0 })
  } finally { await site.close() }
})

test('the last completed line of a call is the one that counts', () => {
  const error = [completed('1,000', '10', '$0.01'), 'tirion: reconnecting', completed('116,615', '891', '$0.07')].join('\n')
  assert.deepEqual(parseTirionCost(error), { inputTokens: 116_615, costCents: 7 })
  assert.equal(parseTirionCost('tirion: session sess_1'), null)
  assert.equal(parseTirionCost(undefined), null)
  assert.equal(parseTirionCost(completed('1', '2', '$1.5')), null, 'a cost that is not in cents is not guessed')
  assert.deepEqual(parseTirionCost(completed('5', '2', '$12.30')), { inputTokens: 5, costCents: 1230 })
})

test('a hostile line of 50,000 characters is read in under 200 ms and gives no cost', () => {
  const started = performance.now()
  for (const filler of ['1,'.repeat(25_000), '1'.repeat(50_000), ' input and '.repeat(5_000)]) assert.equal(parseTirionCost(`tirion: completed in ${filler}`), null)
  assert.ok(performance.now() - started < 200, 'reading the line took too long')
})

test('the facts are worked out again only when shift.json has changed', async () => {
  const site = await startConsole()
  try {
    const store = measuredShift(site.runsDir)
    const read = latestShiftReader()
    assert.equal(read(site.runsDir, 'newest', NOW).testRuns, 27)
    store.writeJson('steps/p001/investigator/app-bug.json', { value: { cause: 'app-bug', counts: [{ setup: 'alone', test: 'approve', attempts: 10, passed: 10, failed: 0 }], round: 1 } })
    assert.equal(read(site.runsDir, 'newest', NOW).testRuns, 27, 'shift.json is the same, so nothing is read again')
    const state = store.readJson('shift.json')
    store.writeJson('shift.json', { ...state, reusedSteps: 300 })
    assert.equal(read(site.runsDir, 'newest', NOW).testRuns, 34, 'shift.json changed, so the facts follow')
  } finally { await site.close() }
})

test('a running shift counts its time up to now, and a cut-off one only to its last heartbeat', async () => {
  const site = await startConsole()
  try {
    const read = latestShiftReader()
    savedShift(site.runsDir, 'live', { alive: true })
    assert.deepEqual([read(site.runsDir, 'live', NOW).status, read(site.runsDir, 'live', NOW).workingMs], ['running', 20 * 60_000])
    const store = savedShift(site.runsDir, 'dead')
    store.writeJson('shift.json', { ...store.readJson('shift.json'), sessions: [{ n: 1, pid: 1, startedAt: stamp(20), lastBeat: stamp(5) }] })
    const dead = read(site.runsDir, 'dead', NOW)
    assert.deepEqual([dead.status, dead.workingMs], ['interrupted', 15 * 60_000], 'the open session ends at its last heartbeat')
  } finally { await site.close() }
})

test('history items carry a title and the rounds they finished', async () => {
  const site = await startConsole()
  try {
    savedShift(site.runsDir, 'quick', { status: 'finished', patrols: [round(1)], createdMinutesAgo: 100, config: { durationMs: 900_000, maxPatrols: 1 } })
    savedShift(site.runsDir, 'long', { status: 'finished', patrols: [round(1), round(2)], createdMinutesAgo: 90, config: { durationMs: 23_400_000, maxPatrols: null } })
    savedShift(site.runsDir, 'other', { status: 'finished', createdMinutesAgo: 80 })
    const shifts = Object.fromEntries((await site.call('GET', '/api/overview')).json().shifts.map(shift => [shift.id, [shift.title, shift.roundsFinished]]))
    assert.deepEqual(shifts, { quick: ['Sample app, quick try', 1], long: ['Sample app, long shift', 2], other: ['Sample app, shift', 0] })
  } finally { await site.close() }
})

test('a saved job says how many runs finished and how many passed', async () => {
  const site = await startConsole()
  try {
    const run = status => ({ status, tests: [] })
    site.api.ctx.jobs.save({ id: 'project-1', kind: 'project', status: 'done', createdAt: stamp(5), folder: '/p', file: 'a.spec.mjs', runs: [run('passed'), run('passed'), run('failed'), run('error')] })
    site.api.ctx.jobs.save({ id: 'web-1', kind: 'website', status: 'writing', createdAt: stamp(4), target: { url: 'https://example.com/' }, runs: [] })
    const jobs = Object.fromEntries((await site.call('GET', '/api/overview')).json().jobs.map(job => [job.id, [job.passed, job.runs]]))
    assert.deepEqual(jobs, { 'project-1': [2, 3], 'web-1': [0, 0] })
  } finally { await site.close() }
})
