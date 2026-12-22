import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runTirion, tirionSettings } from './tirion.mjs'

const FAKE = fileURLToPath(new URL('./test-support/fake-tirion.mjs', import.meta.url))
const TASK = 'Repair one flaky Playwright test. Test file: x.spec.mjs'

const QUICK = { maxAttempts: 3, waitMs: 20 }

async function withTirion(mode, run, bin = FAKE) {
  const dir = mkdtempSync(join(tmpdir(), 'testy-tirion-'))
  const cwd = join(dir, 'work')
  mkdirSync(cwd)
  const log = join(dir, 'tirion.log')
  const settings = tirionSettings({ TESTY_TIRION_BIN: bin, TIRION_HOME: join(dir, 'home'), TESTY_TIRION_PASS_ENV: 'FAKE_TIRION_MODE,FAKE_TIRION_LOG', FAKE_TIRION_MODE: mode, FAKE_TIRION_LOG: log, SONAR_TOKEN: 'must-not-reach-tirion' })
  const calls = () => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean) : [])
  try {
    return await run(settings, cwd, calls)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('Tirion location and home come from the environment, and nothing else is forwarded', () => {
  assert.equal(tirionSettings({}), null)
  const settings = tirionSettings({ TESTY_TIRION_BIN: '/opt/tirion', TIRION_HOME: '/data/tirion', SONAR_TOKEN: 'secret-secret' })
  assert.deepEqual(settings, { bin: '/opt/tirion', env: { TIRION_HOME: '/data/tirion' } })
})

test('a successful headless run reports its output', () => withTirion('ok', async (settings, cwd) => {
  const result = await runTirion({ settings, task: TASK, cwd, timeoutMs: 20_000 })
  assert.equal(result.status, 'succeeded')
  assert.match(result.summary, /fake Tirion finished \(ok\)/)
}))

test('a Tirion failure is reported as a failure, never replaced by a canned patch', () => withTirion('fail', async (settings, cwd) => {
  const result = await runTirion({ settings, task: TASK, cwd, timeoutMs: 20_000 })
  assert.equal(result.status, 'failed')
  assert.equal(result.exitCode, 3)
  assert.match(result.error, /simulated failure/)
}))

test('a Tirion run that hangs is stopped at its time limit', () => withTirion('hang', async (settings, cwd) => {
  const result = await runTirion({ settings, task: TASK, cwd, timeoutMs: 700 })
  assert.equal(result.status, 'timed_out')
  assert.equal(result.timedOut, true)
}))

test('a bare program name is refused instead of being searched for on PATH', async () => {
  const result = await runTirion({ settings: { bin: 'tirion', env: {} }, task: TASK, cwd: tmpdir(), timeoutMs: 5000 })
  assert.equal(result.status, 'failed')
  assert.match(result.error, /must be the full path/)
})

test('a missing Tirion program is a failed run, not a crash', () => withTirion('ok', async (settings, cwd) => {
  const result = await runTirion({ settings, task: TASK, cwd, timeoutMs: 5000 })
  assert.notEqual(result.status, 'succeeded')
}, '/nonexistent/tirion'))

test('a dropped connection is continued in the same session, and counted as one call', () => withTirion('drop:2', async (settings, cwd, calls) => {
  const saved = []
  const reconnects = []
  const result = await runTirion({
    settings, task: TASK, cwd, timeoutMs: 20_000, reconnect: QUICK,
    onSession: info => saved.push(info), onReconnect: info => reconnects.push(info)
  })
  assert.equal(result.status, 'succeeded')
  assert.equal(result.reconnects, 2)
  assert.deepEqual(calls(), ['x.spec.mjs|drop:2', 'x.spec.mjs|drop:2|resume', 'x.spec.mjs|drop:2|resume'])
  assert.deepEqual(saved.map(info => [info.session, info.reconnects]), [['fake-x.spec.mjs', 0], ['fake-x.spec.mjs', 1]], 'the session is saved as soon as it is known')
  assert.deepEqual(reconnects.map(info => [info.attempt, info.waitMs, info.afterRestart]), [[1, 20, false], [2, 40, false]], 'each wait is longer than the last')
}))

test('a connection that never recovers stops after three reconnects and reports a failure', () => withTirion('drop:99', async (settings, cwd, calls) => {
  const result = await runTirion({ settings, task: TASK, cwd, timeoutMs: 20_000, reconnect: QUICK })
  assert.equal(result.status, 'failed')
  assert.equal(result.reconnects, 3)
  assert.equal(calls().length, 4, 'one first call and three reconnects')
  assert.match(result.error, /provider stream failed/)
}))

test('reconnecting stays inside the one total time limit', () => withTirion('drop:99', async (settings, cwd, calls) => {
  const result = await runTirion({ settings, task: TASK, cwd, timeoutMs: 900, reconnect: { maxAttempts: 3, waitMs: 5000 } })
  assert.equal(result.timedOut, true)
  assert.ok(calls().length <= 2, 'the long wait was cut short by the limit')
}))

test('any other failure, and a drop that names no session, are not retried', async () => {
  for (const mode of ['fail', 'drop-nameless']) {
    await withTirion(mode, async (settings, cwd, calls) => {
      const result = await runTirion({ settings, task: TASK, cwd, timeoutMs: 20_000, reconnect: QUICK })
      assert.equal(result.status, 'failed', mode)
      assert.equal(result.reconnects, 0, mode)
      assert.equal(calls().length, 1, mode)
    })
  }
})

test('a session saved before a restart is continued at once, and its earlier reconnects and time still count', () => withTirion('drop:1', async (settings, cwd, calls) => {
  // A first call already ran and lost its connection before the restart.
  await runTirion({ settings, task: TASK, cwd, timeoutMs: 20_000, reconnect: { maxAttempts: 0, waitMs: 1 } })
  const reconnects = []
  const result = await runTirion({
    settings, task: TASK, cwd, timeoutMs: 20_000, reconnect: QUICK,
    resume: { session: 'fake-x.spec.mjs', reconnects: 0, usedMs: 1000 }, onReconnect: info => reconnects.push(info)
  })
  assert.equal(result.status, 'succeeded')
  assert.equal(result.reconnects, 1)
  assert.deepEqual(calls(), ['x.spec.mjs|drop:1', 'x.spec.mjs|drop:1|resume'])
  assert.deepEqual(reconnects.map(info => [info.attempt, info.afterRestart]), [[1, true]])
  const spent = await runTirion({ settings, task: TASK, cwd, timeoutMs: 1000, resume: { session: 'fake-x.spec.mjs', reconnects: 1, usedMs: 1000 } })
  assert.equal(spent.timedOut, true, 'time used before the restart is not given back')
}))
