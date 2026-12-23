// An isolated copy of a project for one test job: a Git worktree at the last commit, outside the project folder.
// The original folder's files are never changed. Git does record the worktree inside the project's own .git folder
// while it exists, and that record is removed again when the job ends.
import { execFile } from 'node:child_process'
import { realpath } from 'node:fs/promises'
import { findProgram, minimalEnvironment } from '../crew/programs.mjs'
import { InputError } from './input-error.mjs'

const GIT_TIMEOUT_MS = 120_000
// Hooks are project code; none of them may run while TESTY makes or removes its copy.
const NO_HOOKS = ['-c', 'core.hooksPath=/dev/null']

function git(args, cwd) {
  return new Promise(resolve => {
    execFile(findProgram('git'), [...NO_HOOKS, ...args], { cwd, env: minimalEnvironment(), timeout: GIT_TIMEOUT_MS, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
      resolve({ ok: !error, output: `${stdout}${stderr}`.trim(), stdout })
    })
  })
}

// The folder itself must be the top of a Git project, so "the last commit" is unambiguous.
export async function checkGitProject(folder) {
  const top = await git(['rev-parse', '--show-toplevel'], folder)
  if (!top.ok) return { ok: false, reason: 'This folder is not a Git project. TESTY works on an isolated copy made with Git, so run `git init` and commit your tests first.' }
  if (await realpath(top.output) !== folder) return { ok: false, reason: 'Pick the folder that holds the .git folder, so TESTY knows exactly which project to copy.' }
  const head = await git(['rev-parse', '--verify', 'HEAD'], folder)
  return head.ok ? { ok: true } : { ok: false, reason: 'This Git project has no commits yet. Commit your tests first; TESTY copies the last commit.' }
}

// The files in the last commit, as paths relative to the folder. The copy TESTY runs in holds exactly these and nothing else.
// NUL-separated, so a name with spaces, accents or a newline is read back exactly as Git has it.
export async function committedFiles(folder) {
  const listed = await git(['ls-tree', '-r', '--name-only', '-z', 'HEAD'], folder)
  return listed.ok ? new Set(listed.stdout.split('\0').filter(name => name !== '')) : new Set()
}

export async function addWorktree(folder, target) {
  const added = await git(['worktree', 'add', '--detach', target], folder)
  if (!added.ok) throw new InputError(`TESTY could not make an isolated copy: ${added.output.split('\n')[0]}`)
}

export async function removeWorktree(folder, target) {
  await git(['worktree', 'remove', '--force', target], folder)
  await git(['worktree', 'prune'], folder)
}
