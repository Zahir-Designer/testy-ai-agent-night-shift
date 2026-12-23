// Test my project: list the Playwright tests in a local folder, then repeat one file in an isolated Git worktree.
// The original folder is never edited. Repairing a project's own tests is not part of this version: this only measures.
import { access, mkdir, symlink } from 'node:fs/promises'
import { join } from 'node:path'
import { takeSlot } from './busy.mjs'
import { addWorktree, checkGitProject, committedFiles, removeWorktree } from './git-worktree.mjs'
import { onlyFields } from './guard.mjs'
import { newId } from './ids.mjs'
import { InputError } from './input-error.mjs'
import { runInBackground } from './jobs.mjs'
import { findPlaywrightSettings } from './playwright-settings.mjs'
import { findTestFiles, resolveFolder } from './project-scan.mjs'
import { parseRepetitions, repeatRuns, summarizeRuns } from './repeat.mjs'

const PLAYWRIGHT_CLI = ['node_modules', '@playwright', 'test', 'cli.js']
const NO_PLAYWRIGHT = 'This project has no Playwright installed. Run `npm install` in the project, then try again.'

// Test files that can actually run: found in the folder and also in the last commit. Ignored, new or only staged files are not in the copy.
async function runnableTestFiles(folder) {
  const [found, committed] = await Promise.all([findTestFiles(folder), committedFiles(folder)])
  return found.filter(item => committed.has(item.file))
}

export async function scanProject(body) {
  const folder = await resolveFolder(onlyFields(body, ['folder']).folder)
  return { folder, git: await checkGitProject(folder), files: await runnableTestFiles(folder) }
}

async function prepareCopy(ctx, job, folder) {
  const work = join(ctx.jobs.dir(job.id), 'work')
  await mkdir(ctx.jobs.dir(job.id), { recursive: true })
  await addWorktree(folder, work)
  // Dependencies are installed in the original folder and are not part of a commit, so the copy links to them read-only by use.
  await symlink(join(folder, 'node_modules'), join(work, 'node_modules'), 'dir').catch(error => { if (error.code !== 'ENOENT') throw error })
  const cli = join(work, ...PLAYWRIGHT_CLI)
  await access(cli).catch(() => { throw new Error(NO_PLAYWRIGHT) })
  return { work, cli }
}

async function measureProject({ ctx, job, folder, signal }) {
  const { work, cli } = await prepareCopy(ctx, job, folder).catch(async error => {
    await removeWorktree(folder, join(ctx.jobs.dir(job.id), 'work'))
    throw error
  })
  try {
    const config = await findPlaywrightSettings({ top: work, file: job.file })
    const runOnce = () => ctx.deps.runSpec({ cli, cwd: work, file: job.file, config, signal })
    await repeatRuns({ count: job.repetitions, gapMs: 0, signal, runOnce, onRun: (run, runs) => { job.runs = [...runs]; ctx.jobs.save(job) } })
    if (signal.aborted) throw new Error('Stopped')
    Object.assign(job, { status: 'done', summary: summarizeRuns(job.runs), finishedAt: new Date().toISOString() })
    ctx.jobs.save(job)
  } finally {
    await removeWorktree(folder, work)
  }
}

async function validProjectRequest(body) {
  onlyFields(body, ['folder', 'file', 'repetitions', 'confirmed'])
  if (body.confirmed !== true) throw new InputError("Tick the box to confirm that you understand this runs your project's own code on this computer.")
  const repetitions = parseRepetitions(body.repetitions)
  const folder = await resolveFolder(body.folder)
  const git = await checkGitProject(folder)
  if (!git.ok) throw new InputError(git.reason)
  const chosen = (await runnableTestFiles(folder)).find(item => item.file === body.file)
  if (!chosen) throw new InputError('Pick one of the test files in the list.')
  return { folder, repetitions, chosen }
}

export async function createProjectTest(ctx, body) {
  const { folder, repetitions, chosen } = await validProjectRequest(body)
  const id = newId('project')
  const slot = takeSlot(ctx, 'project', id)
  try {
    const job = { id, kind: 'project', status: 'running', createdAt: new Date().toISOString(), startedAt: new Date().toISOString(), folder, file: chosen.file, tests: chosen.tests, repetitions, runs: [] }
    ctx.jobs.save(job)
    runInBackground({ work: ctx.work, slot, jobs: ctx.jobs, job, task: signal => measureProject({ ctx, job, folder, signal }) })
    return { id }
  } catch (error) {
    ctx.work.end(slot)
    throw error
  }
}
