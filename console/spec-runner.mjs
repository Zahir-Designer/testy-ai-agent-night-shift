// One real Playwright run of one test file, in a clean environment: no tokens, no PATH search, nothing of ours.
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { RunnerError, parseReport } from '../crew/playwright.mjs'

const MAX_BUFFER = 20 * 1024 * 1024
export const RUN_TIMEOUT_MS = 90_000

// Chrome needs a home and a temporary folder; nothing else from this process is handed on.
export function cleanEnvironment(extra = {}) {
  const { HOME, TMPDIR } = process.env
  return { PATH: '/usr/bin:/bin', CI: '1', ...(HOME && { HOME }), ...(TMPDIR && { TMPDIR }), ...extra }
}

function execute(cli, args, options) {
  return new Promise(resolve => {
    execFile(process.execPath, [cli, ...args], { ...options, maxBuffer: MAX_BUFFER }, (error, stdout, stderr) => resolve({ error, stderr }))
  })
}

// Playwright names the browser's place on this computer when the browser is missing. That is a private folder, so the person is
// told in one plain sentence, with the step to take, and the folder is never shown.
export const BROWSER_MISSING = 'The browser these tests need is not installed on this computer. Run `npx playwright install` in the project, then try again.'
const BROWSER_MISSING_SIGN = /Executable doesn't exist/

export const plainRunError = message => (BROWSER_MISSING_SIGN.test(message) ? BROWSER_MISSING : message)

const brief = rows => rows.map(({ test, status, line, error }) => ({ test, status, line, error }))

async function readRows(reportFile, { error, stderr }) {
  let report
  try {
    report = JSON.parse(await readFile(reportFile, 'utf8'))
  } catch {
    const why = error?.killed ? 'it ran out of time' : (stderr.trim().split('\n')[0] || `exit ${error?.code ?? 'unknown'}`)
    throw new RunnerError(`Playwright wrote no report: ${why}`)
  }
  const rows = parseReport(report)
  if (rows.length === 0) throw new RunnerError('No tests ran.')
  return rows
}

// Resolves to `{ status: 'passed' | 'failed' | 'error', tests, durationMs }`. A browser that would not start is an
// error, never a failed test. A stop request is rethrown so the caller can end the job.
// `config` is the full path of the Playwright settings file to use; without it Playwright looks in `cwd` by itself.
export async function runSpecFile({ cli, cwd, file, config, env = {}, timeoutMs = RUN_TIMEOUT_MS, signal }) {
  const reportDir = await mkdtemp(join(tmpdir(), 'testy-console-'))
  const reportFile = join(reportDir, 'report.json')
  const started = Date.now()
  try {
    const args = ['test', file, ...(config ? [`--config=${config}`] : []), '--reporter=json', '--retries=0', '--workers=1']
    const outcome = await execute(cli, args, { cwd, env: cleanEnvironment({ ...env, PLAYWRIGHT_JSON_OUTPUT_FILE: reportFile }), timeout: timeoutMs, signal })
    if (signal?.aborted) throw signal.reason ?? new Error('Stopped')
    const tests = brief(await readRows(reportFile, outcome))
    return { status: tests.every(row => row.status === 'passed') ? 'passed' : 'failed', tests, durationMs: Date.now() - started }
  } catch (error) {
    if (!(error instanceof RunnerError)) throw error
    return { status: 'error', error: plainRunError(error.message), tests: [], durationMs: Date.now() - started }
  } finally {
    await rm(reportDir, { recursive: true, force: true })
  }
}
