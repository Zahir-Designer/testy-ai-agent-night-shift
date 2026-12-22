// The only place TESTY talks to Git remotes and to GitHub. Both programs are started by full path with a
// short allow-list of commands, so a bug elsewhere cannot make TESTY push to main, merge or force push.
import { execFile } from 'node:child_process'
import { isAbsolute, join } from 'node:path'
import { TRUSTED_DIRS, findProgram } from './programs.mjs'

export const BRANCH_PREFIX = 'testy/'
const SAFE_REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/
const SAFE_BASE = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/
const TESTY_BRANCH = /^testy\/[A-Za-z0-9._-]+$/
const PUSH_REFSPEC = /^[0-9a-f]{40}:refs\/heads\/testy\/[A-Za-z0-9._-]+$/
const FETCH_REFSPEC = /^refs\/heads\/testy\/[A-Za-z0-9._-]+:refs\/heads\/testy\/[A-Za-z0-9._-]+$/
const PULL_REQUEST_URL = /^https:\/\/[^\s/]+\/[^\s/]+\/[^\s/]+\/pull\/(\d+)$/
const NO_COMMIT = '0'.repeat(40)
const GH_DIRS = ['/opt/homebrew/bin', '/usr/local/bin', '/usr/bin']
const ALLOWED_GIT = new Set(['hash-object', 'read-tree', 'update-index', 'write-tree', 'commit-tree', 'update-ref', 'rev-parse', 'ls-tree', 'ls-remote', 'cat-file', 'fetch', 'push'])
const ALLOWED_GH = new Set(['pr list', 'pr create', 'pr edit'])
// Passed to the programs by name, without ever looking at a value. This is how gh and git find their own saved sign-in.
const FORWARDED = ['HOME', 'USER', 'SSH_AUTH_SOCK', 'XDG_CONFIG_HOME', 'GH_TOKEN', 'GITHUB_TOKEN', 'GH_HOST', 'GH_CONFIG_DIR', 'TMPDIR']
const COMMITTER = { GIT_AUTHOR_NAME: 'TESTY', GIT_AUTHOR_EMAIL: 'testy@users.noreply.github.com', GIT_COMMITTER_NAME: 'TESTY', GIT_COMMITTER_EMAIL: 'testy@users.noreply.github.com' }
const TIMEOUT_MS = 120_000
const MAX_BUFFER = 20 * 1024 * 1024
const TAIL_CHARS = 300
const ONLY_TESTY_BRANCHES = 'TESTY only pushes one commit to one testy/ branch, never anything else'

// Publishing needs a repository to publish to. Anything else about the settings is checked here, once,
// and an unusable value turns publishing off with a reason a person can act on.
export function githubSettings(env = process.env) {
  const repo = env.TESTY_GITHUB_REPO
  if (!repo) return { enabled: false, reason: 'TESTY_GITHUB_REPO is not set' }
  if (!SAFE_REPO.test(repo)) return { enabled: false, reason: 'TESTY_GITHUB_REPO must look like owner/name' }
  const base = env.TESTY_GITHUB_BASE ?? 'main'
  if (!SAFE_BASE.test(base) || base.includes('..')) return { enabled: false, reason: 'TESTY_GITHUB_BASE is not a usable branch name' }
  const remote = env.TESTY_GITHUB_REMOTE ?? `https://github.com/${repo}.git`
  if (remote.startsWith('-')) return { enabled: false, reason: 'TESTY_GITHUB_REMOTE must be a Git remote name or address' }
  const ghBin = env.TESTY_GH_BIN ?? null
  if (ghBin && !isAbsolute(ghBin)) return { enabled: false, reason: 'TESTY_GH_BIN must be the full path to the gh program' }
  return { enabled: true, repo, base, remote, ghBin }
}

export const branchFor = findingId => `${BRANCH_PREFIX}${findingId}`

function forwardedEnvironment(env) {
  return Object.fromEntries(FORWARDED.filter(name => env[name] !== undefined).map(name => [name, env[name]]))
}

const firstLines = text => (text ?? '').trim().split('\n').slice(-3).join(' ').slice(-TAIL_CHARS)

function exec(program, args, { cwd, env, input = '', signal }) {
  return new Promise((resolve, reject) => {
    const child = execFile(program, args, { cwd, env, timeout: TIMEOUT_MS, maxBuffer: MAX_BUFFER, signal }, (error, stdout, stderr) => {
      if (error && typeof error.code !== 'number') reject(error)
      else resolve({ code: error ? error.code : 0, stdout, stderr })
    })
    child.stdin.end(input)
  })
}

const isOneArgument = (args, pattern) => args.length === 3 && pattern.test(args[2]) && !args[2].includes('..')

function assertSafeGit(args) {
  if (!ALLOWED_GIT.has(args[0])) throw new Error(`TESTY does not run "git ${args[0]}"`)
  if (args[0] === 'push' && !isOneArgument(args, PUSH_REFSPEC)) throw new Error(ONLY_TESTY_BRANCHES)
  if (args[0] === 'fetch' && !isOneArgument(args, FETCH_REFSPEC)) throw new Error('TESTY only fetches one testy/ branch')
}

// Checked before anything else is looked at, so not even a read can be mistaken for a go-ahead to push main.
function assertTestyBranch(branch) {
  if (!TESTY_BRANCH.test(branch) || branch.includes('..')) throw new Error(ONLY_TESTY_BRANCHES)
}

function assertSafeGh(args) {
  if (!ALLOWED_GH.has(`${args[0]} ${args[1]}`)) throw new Error(`TESTY does not run "gh ${args[0]} ${args[1]}"`)
}

// ---- Git ----

// Runs one allowed git command. Returns its trimmed output, or `raw` output, or null for a failure the caller allowed.
function gitRunner({ repoRoot, env, signal }) {
  const environment = { PATH: TRUSTED_DIRS.join(':'), LC_ALL: 'C', GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0', ...forwardedEnvironment(env), ...COMMITTER }
  const program = findProgram('git')
  return async function git(args, { input, indexFile, allowFailure = false, raw = false } = {}) {
    assertSafeGit(args)
    const childEnv = indexFile ? { ...environment, GIT_INDEX_FILE: indexFile } : environment
    const result = await exec(program, ['-c', 'commit.gpgsign=false', ...args], { cwd: repoRoot, signal, input, env: childEnv })
    if (result.code !== 0 && !allowFailure) throw new Error(`git ${args[0]} failed (exit ${result.code}): ${firstLines(result.stderr)}`)
    if (result.code !== 0) return null
    return raw ? result.stdout : result.stdout.trim()
  }
}

const resolveCommit = (git, ref) => git(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], { allowFailure: true })

async function remoteTip(git, settings, branch) {
  const line = await git(['ls-remote', settings.remote, `refs/heads/${branch}`])
  return line ? line.split(/\s/)[0] : null
}

// The commit new work builds on: the branch itself when it exists (a restart, or a second repair), else null.
async function branchTip(git, settings, branch) {
  assertTestyBranch(branch)
  const local = await resolveCommit(git, `refs/heads/${branch}`)
  if (local) return local
  if (!(await remoteTip(git, settings, branch))) return null
  await git(['fetch', settings.remote, `refs/heads/${branch}:refs/heads/${branch}`])
  return resolveCommit(git, `refs/heads/${branch}`)
}

async function baseCommit(git, settings) {
  return (await resolveCommit(git, `refs/remotes/origin/${settings.base}`)) ?? resolveCommit(git, `refs/heads/${settings.base}`)
}

// The tree of `parent` with one file replaced, built in a private index file.
async function treeWithFile(git, { parent, path, content, indexFile }) {
  const mode = (await git(['ls-tree', parent, '--', path])).split(' ')[0]
  if (!mode) throw new Error(`${path} does not exist in ${parent.slice(0, 8)}`)
  const blob = await git(['hash-object', '-w', '--stdin'], { input: content })
  await git(['read-tree', parent], { indexFile })
  await git(['update-index', '--cacheinfo', `${mode},${blob},${path}`], { indexFile })
  return git(['write-tree'], { indexFile })
}

// One commit that changes one file. When the branch already holds exactly this content, that commit is returned
// unchanged, so repeating the step after a restart never makes a second commit.
async function commitFile(git, settings, tempDir, { branch, parent, tip, path, content, message, name }) {
  assertTestyBranch(branch)
  const tree = await treeWithFile(git, { parent, path, content, indexFile: join(tempDir, `index-${name}`) })
  if (tip && tree === (await git(['rev-parse', `${tip}^{tree}`]))) return { commit: tip, created: false }
  if (tree === (await git(['rev-parse', `${parent}^{tree}`]))) throw new Error(`The patch changes nothing on ${settings.base}`)
  const commit = await git(['commit-tree', tree, '-p', parent, '-m', message])
  await git(['update-ref', `refs/heads/${branch}`, commit, tip ?? NO_COMMIT])
  return { commit, created: true }
}

// A plain push of one commit to a testy/ branch. A branch that already holds the commit is left alone. Never forced.
async function pushBranch(git, settings, branch, commit) {
  assertTestyBranch(branch)
  if ((await remoteTip(git, settings, branch)) === commit) return { pushed: false }
  await git(['push', settings.remote, `${commit}:refs/heads/${branch}`])
  return { pushed: true }
}

// Git for the repository at `repoRoot`. A branch is built from the base branch with plumbing commands and a
// private index file, so the developer's working folder, index and checked-out branch are never touched.
export function createGit({ repoRoot, settings, tempDir, env = process.env, signal }) {
  const git = gitRunner({ repoRoot, env, signal })
  return {
    branchTip: branch => branchTip(git, settings, branch),
    baseCommit: () => baseCommit(git, settings),
    // Raw, because a file's last newline is part of its content.
    fileAt: (commit, path) => git(['cat-file', 'blob', `${commit}:${path}`], { raw: true }),
    commitFile: options => commitFile(git, settings, tempDir, options),
    push: (branch, commit) => pushBranch(git, settings, branch, commit)
  }
}

// ---- GitHub ----

// GitHub through the installed gh program, signed in however the person already signed in. Only listing, opening
// a draft and editing a pull request's text are possible: there is no merge in the allow-list.
export function createGh({ repoRoot, settings, env = process.env, signal }) {
  const environment = { PATH: TRUSTED_DIRS.join(':'), GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', GH_SPINNER_DISABLED: '1', NO_COLOR: '1', ...forwardedEnvironment(env) }
  const program = () => settings.ghBin ?? findProgram('gh', GH_DIRS)

  async function gh(args) {
    assertSafeGh(args)
    const result = await exec(program(), [...args, '--repo', settings.repo], { cwd: repoRoot, env: environment, signal })
    if (result.code !== 0) throw new Error(`gh ${args[0]} ${args[1]} failed (exit ${result.code}): ${firstLines(result.stderr)}`)
    return result.stdout
  }

  return {
    // Every pull request that ever had this head branch, newest first, open or not.
    async findPullRequests(branch) {
      const found = JSON.parse(await gh(['pr', 'list', '--head', branch, '--state', 'all', '--json', 'number,url,state,isDraft', '--limit', '10']))
      return found.sort((a, b) => b.number - a.number)
    },
    async createDraft({ branch, title, bodyFile }) {
      const url = (await gh(['pr', 'create', '--draft', '--base', settings.base, '--head', branch, '--title', title, '--body-file', bodyFile])).trim().split('\n').at(-1)
      const number = PULL_REQUEST_URL.exec(url)?.[1]
      if (!number) throw new Error('gh did not print the address of the new pull request')
      return { number: Number(number), url }
    },
    editBody: (number, bodyFile) => gh(['pr', 'edit', String(number), '--body-file', bodyFile]),
    async isSignedIn() {
      const result = await exec(program(), ['auth', 'status'], { cwd: repoRoot, env: environment, signal })
      return result.code === 0
    }
  }
}
