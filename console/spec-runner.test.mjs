import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cleanEnvironment, runSpecFile } from './spec-runner.mjs'

// A stand-in for the Playwright command line: it writes the JSON report the real one would write.
const FAKE_CLI = `import { writeFileSync } from 'node:fs'
const mode = process.argv.includes('--mode-fail') ? 'failed' : 'passed'
if (process.env.FAKE_NO_REPORT) process.exit(1)
const title = 'secret=' + (process.env.TESTY_TEST_SECRET ?? 'absent') + ' origin=' + (process.env.TESTY_ALLOWED_ORIGIN ?? 'none')
const error = mode === 'failed' ? { message: 'expected visible', location: { line: 7 } } : undefined
writeFileSync(process.env.PLAYWRIGHT_JSON_OUTPUT_FILE, JSON.stringify({ errors: [], suites: [{ specs: [{ title, line: 3, tests: [{ results: [{ status: mode, error }] }] }] }] }))
`

async function fakeCli() {
  const dir = await mkdtemp(join(tmpdir(), 'testy-spec-runner-'))
  const cli = join(dir, 'cli.mjs')
  await writeFile(cli, FAKE_CLI)
  return { dir, cli }
}

test('a passing file gives a passed run and sees none of our environment', async () => {
  const { dir, cli } = await fakeCli()
  process.env.TESTY_TEST_SECRET = 'must-not-leak'
  try {
    const run = await runSpecFile({ cli, cwd: dir, file: 'a.spec.mjs', env: { TESTY_ALLOWED_ORIGIN: 'https://example.com' } })
    assert.equal(run.status, 'passed')
    assert.equal(run.tests[0].test, 'secret=absent origin=https://example.com')
  } finally { delete process.env.TESTY_TEST_SECRET }
})

test('a failing test is a failed run with its line, and a missing report is an error, never a failure', async () => {
  const { dir, cli } = await fakeCli()
  await writeFile(cli, FAKE_CLI.replace("process.argv.includes('--mode-fail')", 'true'))
  const failed = await runSpecFile({ cli, cwd: dir, file: 'a.spec.mjs' })
  assert.deepEqual([failed.status, failed.tests[0].line, failed.tests[0].error], ['failed', 7, 'expected visible'])
  const broken = await runSpecFile({ cli, cwd: dir, file: 'a.spec.mjs', env: { FAKE_NO_REPORT: '1' } })
  assert.equal(broken.status, 'error')
  assert.match(broken.error, /wrote no report/)
})

test('a stop request ends the run instead of being counted as a result', async () => {
  const { dir, cli } = await fakeCli()
  const controller = new AbortController()
  controller.abort(new Error('Stopped'))
  await assert.rejects(runSpecFile({ cli, cwd: dir, file: 'a.spec.mjs', signal: controller.signal }), /Stopped|aborted/i)
})

test('the child environment holds only a safe path, CI, home and temp folders, and what the caller adds', () => {
  const env = cleanEnvironment({ TESTY_ALLOWED_ORIGIN: 'https://example.com' })
  assert.equal(env.PATH, '/usr/bin:/bin')
  assert.equal(env.TESTY_ALLOWED_ORIGIN, 'https://example.com')
  assert.deepEqual(Object.keys(env).filter(name => !['PATH', 'CI', 'HOME', 'TMPDIR', 'TESTY_ALLOWED_ORIGIN'].includes(name)), [])
})
