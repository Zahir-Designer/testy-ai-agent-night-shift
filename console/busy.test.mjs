import test from 'node:test'
import assert from 'node:assert/strict'
import { currentBusy } from './busy.mjs'
import { NOW, savedShift, stamp } from './shift-fixture.mjs'
import { startConsole } from './test-support/harness.mjs'

const inMinutes = minutes => new Date(NOW + 60_000 * minutes).toISOString()

test('a shift started in the terminal makes TESTY busy, and this console cannot stop it', async () => {
  const site = await startConsole()
  try {
    savedShift(site.runsDir, 'terminal', { alive: true })
    assert.deepEqual(currentBusy(site.api.ctx, NOW), {
      kind: 'shift', id: 'terminal', title: 'Sample app, shift', canStop: false, startedAt: stamp(30), endsAt: inMinutes(40), progress: null
    })
    const overview = (await site.call('GET', '/api/overview')).json()
    assert.deepEqual([overview.busy.id, overview.busy.canStop, overview.busy.kind], ['terminal', false, 'shift'])
  } finally { await site.close() }
})

test('the end of a shift is its budget minus its working time, and never before now', async () => {
  const site = await startConsole()
  try {
    savedShift(site.runsDir, 'spent', { alive: true, config: { durationMs: 600_000 } })
    assert.equal(currentBusy(site.api.ctx, NOW).endsAt, inMinutes(0), '20 minutes of work are more than the 10 minute budget')
  } finally { await site.close() }
})

test('a shift that is not alive, or no shift at all, leaves TESTY free', async () => {
  const site = await startConsole()
  try {
    assert.equal(currentBusy(site.api.ctx, NOW), null)
    savedShift(site.runsDir, 'cut-off')
    savedShift(site.runsDir, 'done', { status: 'finished' })
    assert.equal(currentBusy(site.api.ctx, NOW), null)
  } finally { await site.close() }
})

test('work this console started can be stopped, and a test that is running says how far it is', async () => {
  const site = await startConsole()
  try {
    const { ctx } = site.api
    const slot = ctx.work.begin('project', 'project-1')
    ctx.jobs.save({ id: 'project-1', kind: 'project', status: 'running', folder: '/work/app', file: 'tests/a.spec.mjs', repetitions: 5, runs: [{ n: 1 }, { n: 2 }] })
    assert.deepEqual(currentBusy(ctx, NOW), {
      kind: 'project', id: 'project-1', title: 'tests/a.spec.mjs in /work/app', canStop: true, startedAt: slot.startedAt, endsAt: null, progress: { done: 2, total: 5 }
    })
    ctx.work.end(slot)
    const writing = ctx.work.begin('website', 'web-1')
    ctx.jobs.save({ id: 'web-1', kind: 'website', status: 'writing', target: { url: 'https://example.com/' }, runs: [] })
    const busy = currentBusy(ctx, NOW)
    assert.deepEqual([busy.title, busy.progress, busy.endsAt, busy.canStop], ['https://example.com/', null, null, true], 'a test being written has no count yet')
    ctx.work.end(writing)
  } finally { await site.close() }
})

test('a shift started from this console is busy before it has saved anything, and can be stopped', async () => {
  let stopped = 0
  const site = await startConsole({ deps: { spawnShift: () => ({ stop: () => { stopped++ }, exited: new Promise(() => {}) }) } })
  try {
    const { id } = (await site.call('POST', '/api/shifts', { preset: 'quick', confirmed: true })).json()
    const busy = (await site.call('GET', '/api/overview')).json().busy
    assert.deepEqual([busy.kind, busy.id, busy.canStop, busy.endsAt, busy.progress], ['shift', id, true, null, null])
    assert.equal((await site.call('POST', '/api/stop', {})).status, 200)
    assert.equal(stopped, 1)
  } finally { await site.close() }
})

test('a console shift that has saved its state shows its end, and counts as the same one thing', async () => {
  const site = await startConsole({ deps: { spawnShift: () => ({ stop: () => {}, exited: new Promise(() => {}) }) } })
  try {
    const { id } = (await site.call('POST', '/api/shifts', { preset: 'quick', confirmed: true })).json()
    savedShift(site.runsDir, id, { alive: true })
    const busy = currentBusy(site.api.ctx, NOW)
    assert.deepEqual([busy.id, busy.canStop, busy.endsAt], [id, true, inMinutes(40)])
  } finally { await site.close() }
})

test('while a shift is alive, nothing else can be started and the answer is one plain sentence', async () => {
  const site = await startConsole({ deps: { spawnShift: () => assert.fail('no shift may start') } })
  try {
    savedShift(site.runsDir, 'terminal', { alive: true })
    const answer = await site.call('POST', '/api/shifts', { preset: 'quick', confirmed: true })
    assert.equal(answer.status, 409)
    assert.equal(answer.json().error, 'A shift is already running. Wait for it to finish.')
  } finally { await site.close() }
})

test('a website test cannot be written or run while a shift is alive', async () => {
  const site = await startConsole({ deps: { runTirion: async () => assert.fail('Tirion must not be asked'), runSpec: async () => assert.fail('nothing may run') } })
  try {
    savedShift(site.runsDir, 'terminal', { alive: true })
    const request = { url: 'https://example.com/pricing', goal: 'Open pricing.', expected: 'A price appears.', confirmed: true }
    const writing = await site.call('POST', '/api/website-tests', request)
    assert.equal(writing.status, 409)
    assert.equal(writing.json().error, 'A shift is already running. Wait for it to finish.')
    site.api.ctx.jobs.save({ id: 'web-1', kind: 'website', status: 'review', target: { url: request.url, origin: 'https://example.com' }, runs: [] })
    const running = await site.call('POST', '/api/website-tests/web-1/run', { repetitions: 3, confirmed: true })
    assert.equal(running.status, 409)
    assert.equal(site.api.ctx.jobs.read('web-1').status, 'review', 'a refused job is left as it was')
  } finally { await site.close() }
})
