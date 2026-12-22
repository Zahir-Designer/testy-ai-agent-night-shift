import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runTirion, tirionSettings } from './tirion.mjs'

const FAKE = fileURLToPath(new URL('./test-support/fake-tirion.mjs', import.meta.url))
const TASK = 'Repair one flaky Playwright test. Test file: x.spec.mjs'

async function withTirion(mode, run, bin = FAKE) {
  const cwd = mkdtempSync(join(tmpdir(), 'testy-tirion-'))
  const settings = tirionSettings({ TESTY_TIRION_BIN: bin, TIRION_HOME: join(cwd, 'home'), TESTY_TIRION_PASS_ENV: 'FAKE_TIRION_MODE', FAKE_TIRION_MODE: mode, SONAR_TOKEN: 'must-not-reach-tirion' })
  try {
    return await run(settings, cwd)
  } finally {
    rmSync(cwd, { recursive: true, force: true })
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
