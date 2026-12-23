import test from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkTirionSignIn, signInProblem } from './tirion-sign-in.mjs'
import { tirionSettings } from './tirion.mjs'

const FAKE = fileURLToPath(new URL('./test-support/fake-tirion.mjs', import.meta.url))
const REAL_WORDS = {
  expired: "tirion: session sess_0ca618d0a0a72606\ntirion: failed after 11s, no tool calls, claude-sonnet-5-5, session sess_0ca618d0a0a72606\nerror: Claude Code isn't signed in · sign in with `claude auth login`",
  noUser: "tirion: session sess_db50b0fd57013599\nerror: Claude Code couldn't find your sign-in and the USER environment variable is missing · pass USER to Tirion and run `claude auth status` in the same environment"
}

function withFake(mode, body, bin = FAKE) {
  const dir = mkdtempSync(join(tmpdir(), 'testy-signin-'))
  const log = join(dir, 'tirion.log')
  const settings = tirionSettings({ TESTY_TIRION_BIN: bin, TIRION_HOME: join(dir, 'home'), TESTY_TIRION_PASS_ENV: 'FAKE_TIRION_MODE,FAKE_TIRION_LOG', FAKE_TIRION_MODE: mode, FAKE_TIRION_LOG: log, SONAR_TOKEN: 'must-not-reach-tirion' })
  const calls = () => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean) : [])
  return Promise.resolve(body(settings, calls, dir)).finally(() => rmSync(dir, { recursive: true, force: true }))
}

test('a failed run is a sign-in problem only when Tirion says so, and the words never include a session', () => {
  const failed = error => ({ status: 'failed', exitCode: 1, error })
  const expired = signInProblem(failed(REAL_WORDS.expired))
  assert.match(expired.reason, /sign-in has expired or is missing/)
  assert.match(expired.step, /sign in to Tirion again/)
  const noUser = signInProblem(failed(REAL_WORDS.noUser))
  assert.match(noUser.step, /TESTY_TIRION_PASS_ENV/)
  for (const found of [expired, noUser]) assert.doesNotMatch(`${found.reason} ${found.step}`, /sess_|db50b0fd|0ca618d0/)
  for (const error of ['fake Tirion: simulated failure', 'provider stream failed: connection reset', '']) assert.equal(signInProblem(failed(error)), null, error)
  assert.equal(signInProblem({ status: 'succeeded', exitCode: 0, error: REAL_WORDS.expired }), null, 'a run that finished is never a sign-in problem')
})

test('a signed-in Tirion answers the small question, in an empty folder that is removed afterwards', () => withFake('ok', async (settings, calls) => {
  const result = await checkTirionSignIn({ settings, timeoutMs: 20_000 })
  assert.deepEqual(result, { answering: true, message: 'signed in and answering' })
  assert.deepEqual(calls(), ['sign-in-check|ok'])
}))

test('the check runs in an empty temporary folder, outside the project', () => withFake('ok', async (_settings, _calls, dir) => {
  const program = join(dir, 'tirion')
  writeFileSync(program, `#!/bin/sh\npwd > "${dir}/where"\nls -A | wc -l > "${dir}/entries"\necho "$*" > "${dir}/arguments"\n`)
  chmodSync(program, 0o755)
  const result = await checkTirionSignIn({ settings: { bin: program, env: {} }, timeoutMs: 20_000 })
  assert.equal(result.answering, true)
  const where = readFileSync(join(dir, 'where'), 'utf8').trim()
  assert.equal(Number(readFileSync(join(dir, 'entries'), 'utf8')), 0, 'the folder is empty')
  assert.ok(!where.startsWith(fileURLToPath(new URL('..', import.meta.url))), 'it is not inside the project')
  assert.equal(existsSync(where), false, 'the folder is removed again')
  assert.match(readFileSync(join(dir, 'arguments'), 'utf8'), /^--prompt TESTY sign-in check/)
}))

test('an expired sign-in is reported as the exact step to take, without the session or any secret', () => withFake('signed-out', async (settings, calls) => {
  const result = await checkTirionSignIn({ settings, timeoutMs: 20_000 })
  assert.equal(result.answering, false)
  assert.equal(result.kind, 'sign-in')
  assert.match(result.step, /sign in to Tirion again/)
  assert.doesNotMatch(JSON.stringify(result), /sess_|must-not-reach-tirion/)
  assert.equal(calls().length, 1, 'a tiny check is one call; it is never retried')
}))

test('a Tirion that does not answer in time, or fails for another reason, is told apart from a sign-in problem', async () => {
  await withFake('hang', async settings => {
    const result = await checkTirionSignIn({ settings, timeoutMs: 600 })
    assert.deepEqual([result.answering, result.kind], [false, 'timeout'])
    assert.match(result.step, /did not answer/)
  })
  await withFake('fail', async settings => {
    const result = await checkTirionSignIn({ settings, timeoutMs: 20_000 })
    assert.deepEqual([result.answering, result.kind], [false, 'failed'])
    assert.match(result.step, /by hand/)
    assert.doesNotMatch(JSON.stringify(result), /simulated failure/, 'what Tirion printed is never repeated')
  })
})
