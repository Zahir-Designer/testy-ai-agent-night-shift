import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseDuration, parseOptions } from './options.mjs'
import { createRedactor } from './redact.mjs'
import { createLedger, createStore, slug } from './store.mjs'
import { formatDuration, interruptions, summarizeTime } from './timeline.mjs'

async function withStore(run, redact) {
  const dir = mkdtempSync(join(tmpdir(), 'testy-store-'))
  try {
    return await run(createStore(dir, redact), dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('writes are atomic and leave no temporary file behind', () => withStore((store, dir) => {
  store.writeJson('a/b.json', { ok: true })
  assert.deepEqual(store.readJson('a/b.json'), { ok: true })
  assert.deepEqual(readdirSync(join(dir, 'a')), ['b.json'])
  assert.equal(store.readJson('missing.json'), null)
}))

test('a half-written file from a killed writer is ignored and never read as a step', () => withStore(async (store, dir) => {
  writeFileSync(join(dir, 'x.json.123.tmp'), '{"half":')
  assert.deepEqual(store.list('.'), [])
  assert.equal(store.readJson('x.json'), null)
}))

test('redaction removes the home directory, the repository path and secret values', () => withStore((store, dir) => {
  const redact = createRedactor({ env: { SONAR_TOKEN: 'abcdef123456', PATH: '/bin' }, repoRoot: join(homedir(), 'project') })
  const text = `${homedir()}/project/x ${homedir()}/other abcdef123456 ${tmpdir()}/y`
  assert.equal(redact(text), '<repo>/x ~/other [redacted] <tmp>/y')
  const redacted = createStore(dir, redact)
  redacted.writeJson('r.json', { path: join(homedir(), 'secret-dir'), token: 'abcdef123456' })
  const saved = JSON.stringify(redacted.readJson('r.json'))
  assert.ok(!saved.includes(homedir()) && !saved.includes('abcdef123456'))
}))

test('a finished step is returned from disk and its work is not run again', () => withStore(async store => {
  const reused = []
  const ledger = createLedger(store, { onReuse: key => reused.push(key) })
  let runs = 0
  const work = async () => ({ runs: ++runs })
  assert.deepEqual(await ledger.run('p001/step', work), { runs: 1 })
  assert.deepEqual(await createLedger(store, { onReuse: key => reused.push(key) }).run('p001/step', work), { runs: 1 })
  assert.equal(runs, 1)
  assert.deepEqual(reused, ['p001/step'])
  assert.equal(existsSync(store.resolve('steps/p001/step.json')), true)
}))

test('slug keeps file names short and safe', () => {
  assert.equal(slug('Approve moves a pending claim -> "Approved"!'), 'approve-moves-a-pending-claim-approved')
  assert.equal(slug('---a---'), 'a')
  assert.equal(slug('-'.repeat(100_000)), '')
})

test('durations and shift options are read strictly', () => {
  assert.equal(parseDuration('6.5h'), 23_400_000)
  assert.equal(parseDuration('90'), 90_000)
  assert.throws(() => parseDuration('soon'))
  const options = parseOptions(['--id', 'night-1', '--duration', '30m', '--interval', '5s', '--repetitions', '4', '--patrols', '2'])
  assert.deepEqual(options, { id: 'night-1', resume: false, durationMs: 1_800_000, intervalMs: 5000, repetitions: 4, maxPatrols: 2 })
  assert.deepEqual(parseOptions(['--resume', 'night-1']), { id: 'night-1', resume: true })
  assert.throws(() => parseOptions(['--id', '../escape']))
  assert.throws(() => parseOptions(['--repetitions', '0']))
})

test('downtime between sessions is reported and never counted as work', () => {
  const state = { sessions: [
    { startedAt: '2026-12-23T00:00:00Z', endedAt: '2026-12-23T01:00:00Z', endReason: 'interrupted' },
    { startedAt: '2026-12-23T03:00:00Z', endedAt: '2026-12-23T03:30:00Z', endReason: 'finished' }
  ] }
  const time = summarizeTime(state, Date.parse('2026-12-23T04:00:00Z'))
  assert.equal(time.activeMs, 90 * 60_000)
  assert.equal(time.downtimeMs, 2 * 3_600_000)
  assert.equal(time.longestMs, 3_600_000)
  assert.equal(interruptions(state).length, 1)
  assert.equal(formatDuration(time.activeMs), '1h 30m')
})
