// A website test in two clicks. First: Tirion writes a Playwright test from what the person said, and TESTY shows it.
// Second: TESTY repeats that test the chosen number of times, with a pause between runs, and reports how steady it is.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { takeSlot } from './busy.mjs'
import { HttpError, onlyFields } from './guard.mjs'
import { newId } from './ids.mjs'
import { InputError } from './input-error.mjs'
import { runInBackground } from './jobs.mjs'
import { parseRepetitions, repeatRuns, summarizeRuns } from './repeat.mjs'
import { CONFIG_SOURCE, SITE_TEST_SOURCE, SPEC_FILE, buildTask, checkSpec } from './website-spec.mjs'
import { parseWebsiteInput } from './website-input.mjs'
import { readChecks, withoutChecksComments } from './website-checks.mjs'

const WRITE_TIMEOUT_MS = 10 * 60_000
// The first try, and one more that is told what was wrong with the first.
const WRITE_ATTEMPTS = 2
const MISSING_TIRION = 'Tirion is not set up, so it cannot write the test. Open Setup and follow the step for Tirion.'

// One round with Tirion. `problems` is empty the first time, and names what was wrong the second time.
async function askTirion({ ctx, job, suite, signal, problems }) {
  const task = buildTask({ url: job.target.url, goal: job.goal, expected: job.expected, problems })
  // An old file must not be mistaken for a new one if Tirion writes nothing this time.
  await rm(join(suite, SPEC_FILE), { force: true })
  const result = await ctx.deps.runTirion({ settings: ctx.deps.tirionSettings, task, cwd: suite, timeoutMs: WRITE_TIMEOUT_MS, signal })
  if (result.status !== 'succeeded') throw new Error(`Tirion did not finish the test${result.error ? `: ${result.error}` : '.'}`)
  return readFile(join(suite, SPEC_FILE), 'utf8').catch(() => { throw new Error('Tirion finished but wrote no test file.') })
}

// Unsafe code is refused at once. A test that does not say what it checks gets one more try, told what was wrong.
async function writeCheckedTest({ ctx, job, suite, signal }) {
  let problems = []
  for (let attempt = 1; attempt <= WRITE_ATTEMPTS; attempt++) {
    const source = await askTirion({ ctx, job, suite, signal, problems })
    const unsafe = checkSpec(withoutChecksComments(source), job.target.origin)
    if (unsafe.length > 0) throw new Error(`Tirion wrote a test that TESTY will not run, because ${unsafe.join(' and ')}. Nothing was run.`)
    const read = readChecks(source, job.expected)
    if (read.problems.length === 0) return { source, checks: read.checks }
    problems = read.problems
  }
  throw new Error(`Tirion wrote a test twice that does not say clearly what it checks, because ${problems.join(' and ')}. Nothing was run. Try again, or write what should appear as a few short, separate things.`)
}

async function writeTest({ ctx, job, signal }) {
  const { jobs, deps } = ctx
  if (!deps.tirionSettings) throw new Error(MISSING_TIRION)
  const suite = join(jobs.dir(job.id), 'suite')
  await mkdir(suite, { recursive: true })
  await writeFile(join(suite, 'site-test.mjs'), SITE_TEST_SOURCE)
  await writeFile(join(suite, 'playwright.config.mjs'), CONFIG_SOURCE)
  const { source, checks } = await writeCheckedTest({ ctx, job, suite, signal })
  Object.assign(job, { status: 'review', test: source, checks })
  jobs.save(job)
}

// Step one. Returns at once; the job moves from "writing" to "review" (or "error").
export function createWebsiteTest(ctx, body) {
  const input = parseWebsiteInput(onlyFields(body, ['url', 'goal', 'expected', 'confirmed']))
  const id = newId('web')
  const slot = takeSlot(ctx, 'website', id)
  try {
    const job = { id, kind: 'website', status: 'writing', createdAt: new Date().toISOString(), target: { url: input.url, origin: input.origin }, goal: input.goal, expected: input.expected, confirmedAllowed: true, test: null, runs: [] }
    ctx.jobs.save(job)
    runInBackground({ work: ctx.work, slot, jobs: ctx.jobs, job, task: signal => writeTest({ ctx, job, signal }) })
    return { id }
  } catch (error) {
    ctx.work.end(slot)
    throw error
  }
}

async function repeatTest({ ctx, job, signal }) {
  const suite = join(ctx.jobs.dir(job.id), 'suite')
  const runOnce = () => ctx.deps.runSpec({ cli: ctx.deps.playwrightCli, cwd: suite, file: SPEC_FILE, env: { TESTY_ALLOWED_ORIGIN: job.target.origin }, signal })
  await repeatRuns({ count: job.repetitions, gapMs: ctx.deps.gapMs, signal, runOnce, onRun: (run, runs) => { job.runs = [...runs]; ctx.jobs.save(job) } })
  if (signal.aborted) throw new Error('Stopped')
  Object.assign(job, { status: 'done', summary: summarizeRuns(job.runs), finishedAt: new Date().toISOString() })
  ctx.jobs.save(job)
}

// Step two, after the person has read the test. It needs its own clear click and its own confirmation.
export function runWebsiteTest(ctx, id, body) {
  onlyFields(body, ['repetitions', 'confirmed'])
  const job = ctx.jobs.read(id)
  if (job?.kind !== 'website') throw new HttpError(404, 'There is no such website test.')
  if (job.status !== 'review') throw new HttpError(409, 'This test is not waiting to be run.')
  const repetitions = parseRepetitions(body.repetitions)
  if (body.confirmed !== true) throw new InputError('Tick the box to confirm that you are allowed to test this site.')
  const slot = takeSlot(ctx, 'website', id)
  Object.assign(job, { status: 'running', repetitions, startedAt: new Date().toISOString(), pauseSeconds: ctx.deps.gapMs / 1000 })
  ctx.jobs.save(job)
  runInBackground({ work: ctx.work, slot, jobs: ctx.jobs, job, task: signal => repeatTest({ ctx, job, signal }) })
  return { id }
}
