// A throwaway repository, a throwaway remote and a fake `gh`, for the tests that publish. Nothing here can reach
// a real remote or a real GitHub: the "remote" is a bare repository in the temporary folder.
import { execFileSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { githubSettings } from '../github.mjs'

const REAL_ROOT = fileURLToPath(new URL('../../', import.meta.url))
const FAKE_GH_SOURCE = fileURLToPath(new URL('./fake-gh.mjs', import.meta.url))
const GIT = '/usr/bin/git'
const IDENTITY = ['-c', 'user.name=Test', '-c', 'user.email=test@example.com']
const CLEAN_ENV = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }

// The fake runs under the very node that runs the tests, so it needs no PATH lookup.
function installFakeGh(dir) {
  const source = readFileSync(FAKE_GH_SOURCE, 'utf8').replace(/^#!.*\n/, '')
  const bin = join(dir, 'gh')
  writeFileSync(bin, `#!${process.execPath}\n${source}`)
  chmodSync(bin, 0o755)
  return bin
}

export function makeRepoWorld() {
  const dir = mkdtempSync(join(tmpdir(), 'testy-publish-'))
  const repoRoot = join(dir, 'repo')
  const remote = join(dir, 'remote.git')
  const ghDir = join(dir, 'gh-bin')
  mkdirSync(repoRoot)
  mkdirSync(ghDir)
  for (const name of ['sample', 'demo', 'TESTY_RULES.md']) cpSync(join(REAL_ROOT, name), join(repoRoot, name), { recursive: true })
  const git = (cwd, ...args) => execFileSync(GIT, [...IDENTITY, ...args], { cwd, env: CLEAN_ENV, encoding: 'utf8' }).trim()
  git(dir, 'init', '--bare', '-b', 'main', remote)
  git(repoRoot, 'init', '-b', 'main')
  git(repoRoot, 'add', '.')
  git(repoRoot, 'commit', '-m', 'Start')
  git(repoRoot, 'remote', 'add', 'origin', remote)
  git(repoRoot, 'push', 'origin', 'main')
  const ghBin = installFakeGh(ghDir)
  const remoteGit = (...args) => git(remote, ...args)
  const readState = () => (existsSync(join(ghDir, 'gh-state.json')) ? JSON.parse(readFileSync(join(ghDir, 'gh-state.json'), 'utf8')) : { pullRequests: [] })
  return {
    dir,
    repoRoot,
    remote,
    ghDir,
    git: (...args) => git(repoRoot, ...args),
    remoteGit,
    github: githubSettings({ TESTY_GITHUB_REPO: 'acme/expenses', TESTY_GITHUB_REMOTE: remote, TESTY_GH_BIN: ghBin }),
    pullRequests: () => readState().pullRequests,
    ghCalls: () => (existsSync(join(ghDir, 'gh.log')) ? readFileSync(join(ghDir, 'gh.log'), 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line)) : []),
    dieAfterNextCreate: () => writeFileSync(join(ghDir, 'die-after-create'), ''),
    remoteBranches: () => remoteGit('for-each-ref', '--format=%(refname:short)', 'refs/heads').split('\n').filter(Boolean),
    commitsAhead: branch => Number(remoteGit('rev-list', '--count', `main..${branch}`)),
    cleanup: () => rmSync(dir, { recursive: true, force: true })
  }
}
