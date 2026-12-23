// The console's JSON API as plain functions: `handle(method, path, body)` returns data or throws an HttpError.
// The HTTP protections live in server.mjs and guard.mjs; nothing here touches a socket.
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { runTirion, tirionSettings } from '../crew/tirion.mjs'
import { HttpError } from './guard.mjs'
import { isSafeId } from './ids.mjs'
import { saveAnswer } from './answers.mjs'
import { currentBusy } from './busy.mjs'
import { createJobs, createWork, jobTitle, viewJob } from './jobs.mjs'
import { latestShiftReader } from './latest-shift.mjs'
import { buildMorningReport } from './morning.mjs'
import { REPORT_CONTENT_POLICY } from './report-page.mjs'
import { renderShiftReport } from './report-input.mjs'
import { createProjectTest, scanProject } from './project-test.mjs'
import { REPEAT_LIMITS, completedRuns } from './repeat.mjs'
import { buildLiveView } from './shift-view.mjs'
import { createSetupChecks } from './setup-checks.mjs'
import { readShift } from './shift-state.mjs'
import { PRESETS, listShifts, spawnShiftProcess, startShift } from './shifts.mjs'
import { runSpecFile } from './spec-runner.mjs'
import { createWebsiteTest, runWebsiteTest } from './website-test.mjs'
import { WEBSITE_LIMITS } from './website-input.mjs'

export const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url))

export function defaultDeps(env = process.env) {
  const setup = createSetupChecks({ env })
  return {
    runChecks: options => setup.run(options),
    runTirion,
    tirionSettings: tirionSettings(env),
    runSpec: runSpecFile,
    gapMs: REPEAT_LIMITS.gapMs,
    playwrightCli: env.TESTY_PLAYWRIGHT_CLI ?? join(REPO_ROOT, 'node_modules', '@playwright', 'test', 'cli.js'),
    spawnShift: spawnShiftProcess
  }
}

function jobLine(job, work) {
  const view = viewJob(job, work)
  const finished = completedRuns(job.runs ?? [])
  return {
    id: job.id,
    kind: job.kind,
    status: view.status,
    createdAt: job.createdAt,
    title: jobTitle(job),
    verdict: job.summary?.title ?? null,
    passed: finished.filter(run => run.status === 'passed').length,
    runs: finished.length
  }
}

function overview(ctx) {
  const { work } = ctx
  const shifts = listShifts(ctx.runsDir)
  return {
    busy: currentBusy(ctx),
    latest: shifts.length > 0 ? ctx.latestShift(ctx.runsDir, shifts[0].id) : null,
    shifts,
    jobs: ctx.jobs.list().map(job => jobLine(job, work)),
    presets: PRESETS,
    limits: { repeat: REPEAT_LIMITS, website: WEBSITE_LIMITS }
  }
}

// A shift this console has just started writes nothing for its first seconds; until it does, it is "starting", not unknown.
function isStarting(ctx, id) {
  const current = ctx.work.current
  return current?.kind === 'shift' && current.id === id
}

function shiftDetail(ctx, id) {
  const entry = readShift(ctx.runsDir, id)
  if (!entry && isStarting(ctx, id)) return { starting: true, live: null, morning: null }
  if (!entry) throw new HttpError(404, 'There is no such shift.')
  return { live: buildLiveView(entry), morning: buildMorningReport(entry) }
}

// A route that answers with a page instead of JSON: the server sends `html` under the page's own content policy.
export class HtmlPage {
  constructor(html, policy) {
    this.html = html
    this.policy = policy
  }
}

// The designed morning report, the same one the person shares. `?answers=1` adds their own answers.
function shiftReportPage(ctx, id, query) {
  const entry = readShift(ctx.runsDir, id)
  if (!entry) throw new HttpError(404, 'There is no such shift.')
  return new HtmlPage(renderShiftReport(entry, { answers: query.answers === '1' }), REPORT_CONTENT_POLICY)
}

function jobDetail(ctx, id) {
  const job = isSafeId(id) ? ctx.jobs.read(id) : null
  if (!job) throw new HttpError(404, 'There is no such job.')
  return viewJob(job, ctx.work)
}

function stopWork(ctx) {
  const current = ctx.work.current
  if (!current) throw new HttpError(409, 'Nothing started from this console is running.')
  current.controller.abort(new Error('Stopped'))
  return { stopping: current.id }
}

// Each route is a method, a path pattern and a handler. A new screen adds a line here.
const ROUTES = [
  ['GET', /^\/api\/overview$/, ctx => overview(ctx)],
  ['GET', /^\/api\/setup$/, async ctx => ({ checks: await ctx.deps.runChecks() })],
  ['POST', /^\/api\/setup\/recheck$/, async ctx => ({ checks: await ctx.deps.runChecks({ fresh: true }) })],
  ['GET', /^\/api\/shifts\/([^/]+)$/, (ctx, [id]) => shiftDetail(ctx, id)],
  ['GET', /^\/api\/shifts\/([^/]+)\/report\.html$/, (ctx, [id], _body, query) => shiftReportPage(ctx, id, query)],
  ['POST', /^\/api\/shifts\/([^/]+)\/answers$/, (ctx, [id], body) => saveAnswer(ctx, id, body)],
  ['POST', /^\/api\/shifts$/, (ctx, _params, body) => startShift(ctx, body)],
  ['GET', /^\/api\/jobs\/([^/]+)$/, (ctx, [id]) => jobDetail(ctx, id)],
  ['POST', /^\/api\/stop$/, ctx => stopWork(ctx)],
  ['POST', /^\/api\/website-tests$/, (ctx, _params, body) => createWebsiteTest(ctx, body)],
  ['POST', /^\/api\/website-tests\/([^/]+)\/run$/, (ctx, [id], body) => runWebsiteTest(ctx, id, body)],
  ['POST', /^\/api\/projects\/scan$/, (_ctx, _params, body) => scanProject(body)],
  ['POST', /^\/api\/project-tests$/, (ctx, _params, body) => createProjectTest(ctx, body)]
]

function decodePart(part) {
  try {
    return decodeURIComponent(part)
  } catch {
    throw new HttpError(400, 'That address is not valid.')
  }
}

export function createApi({ runsDir = join(REPO_ROOT, 'runs'), repoRoot = REPO_ROOT, deps = {} } = {}) {
  const ctx = { runsDir, repoRoot, work: createWork(), jobs: createJobs({ runsDir, repoRoot }), latestShift: latestShiftReader(), deps: { ...defaultDeps(), ...deps } }
  return {
    ctx,
    async handle(method, path, body = {}, query = {}) {
      for (const [routeMethod, pattern, handler] of ROUTES) {
        const match = routeMethod === method ? pattern.exec(path) : null
        if (match) return handler(ctx, match.slice(1).map(decodePart), body, query)
      }
      throw new HttpError(404, 'Not found.')
    }
  }
}
