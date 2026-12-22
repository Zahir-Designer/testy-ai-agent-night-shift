import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { markRows } from './evidence.mjs'

const DEFAULT_CLI = fileURLToPath(new URL('../node_modules/@playwright/test/cli.js', import.meta.url))
const INFRASTRUCTURE = /browserType\.launch|Executable doesn't exist|Failed to launch|ECONNREFUSED|Cannot find module/
const MAX_BUFFER = 20 * 1024 * 1024

export class RunnerError extends Error {
  constructor(message) {
    super(message)
    this.name = 'RunnerError'
  }
}

function escapeRegExp(text) {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)
}

// Playwright matches --grep against the full title: project, file, describe names and the test
// title joined by single spaces. So the exact title is anchored at the end and must follow the
// start or a space. A test whose title merely ends the same way is caught by the one-row check below.
export function exactTitleGrep(title) {
  return `(?:^| )${escapeRegExp(title)}$`
}

function childEnvironment({ seed, variant, reportFile }) {
  const env = { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: reportFile, TESTY_LATENCY_SEED: String(seed), CI: '1' }
  for (const name of Object.keys(env)) if (name.startsWith('SONAR_')) delete env[name]
  delete env.TESTY_APP_VARIANT
  if (variant) env.TESTY_APP_VARIANT = variant
  return env
}

function collectSpecs(suite) {
  return [...(suite.specs ?? []), ...(suite.suites ?? []).flatMap(collectSpecs)]
}

function readEvents(result) {
  const attachment = (result.attachments ?? []).find(item => item.name === 'app-events' && item.body)
  return attachment ? JSON.parse(Buffer.from(attachment.body, 'base64').toString('utf8')) : []
}

function readAttachment(result, name) {
  const attachment = (result.attachments ?? []).find(item => item.name === name && item.body)
  return attachment ? Buffer.from(attachment.body, 'base64').toString('utf8') : null
}

function firstLine(text = '') {
  // eslint-disable-next-line no-control-regex
  return text.replaceAll(/\u001B\[[0-9;]*m/g, '').split('\n').find(line => line.trim()) ?? ''
}

// One row per test result in a Playwright JSON report. A browser that never started is an
// infrastructure error, not a test failure, so it throws instead of becoming evidence.
export function parseReport(report) {
  if ((report.errors ?? []).length > 0 && collectSpecs({ suites: report.suites }).length === 0) {
    throw new RunnerError(`Playwright reported an error: ${firstLine(report.errors[0].message)}`)
  }
  return report.suites.flatMap(collectSpecs).map(spec => {
    const result = spec.tests[0].results.at(-1) ?? { status: 'skipped' }
    const message = result.error?.message ?? ''
    if (INFRASTRUCTURE.test(message)) throw new RunnerError(`Test infrastructure failed: ${firstLine(message)}`)
    // The failing line is where the error was thrown; a passing test reports the line it starts on.
    const line = result.error?.location?.line ?? spec.line ?? null
    return { test: spec.title, status: result.status, durationMs: result.duration ?? 0, error: firstLine(message), line, browser: readAttachment(result, 'browser-version'), events: readEvents(result) }
  })
}

function execute(cli, args, options) {
  return new Promise(resolve => {
    execFile(process.execPath, [cli, ...args], { ...options, maxBuffer: MAX_BUFFER }, (error, stdout, stderr) => resolve({ error, stderr }))
  })
}

// Runs one real Playwright invocation: one fresh app on an ephemeral loopback port, one data set.
export async function runPlaywright({ cwd, file, test, seed, variant, timeoutMs = 120_000, signal, cli = process.env.TESTY_PLAYWRIGHT_CLI ?? DEFAULT_CLI }) {
  const reportDir = await mkdtemp(join(tmpdir(), 'testy-report-'))
  const reportFile = join(reportDir, 'report.json')
  const args = ['test', file, ...(test ? ['--grep', exactTitleGrep(test)] : [])]
  try {
    const startedAt = new Date().toISOString()
    const { error, stderr } = await execute(cli, args, { cwd, env: childEnvironment({ seed, variant, reportFile }), timeout: timeoutMs, signal })
    if (signal?.aborted) throw signal.reason ?? new Error('Aborted')
    let report
    try {
      report = JSON.parse(await readFile(reportFile, 'utf8'))
    } catch {
      throw new RunnerError(`Playwright wrote no report (${error?.killed ? 'timed out' : `exit ${error?.code ?? 'unknown'}`}): ${firstLine(stderr)}`)
    }
    const rows = parseReport(report)
    if (test && rows.length !== 1) throw new RunnerError(`Running "${test}" alone ran ${rows.length} tests, not exactly one`)
    const finishedAt = new Date().toISOString()
    return markRows(rows.map(row => ({ ...row, startedAt, finishedAt, variant: variant ?? 'normal' })))
  } finally {
    await rm(reportDir, { recursive: true, force: true })
  }
}
