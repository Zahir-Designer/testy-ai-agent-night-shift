import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, realpath, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { savedShift } from './shift-fixture.mjs'
import { idle, startConsole, waitFor } from './test-support/harness.mjs'

const SPEC = "import { test } from '@playwright/test'\ntest('works', async () => {})\ntest(\"it's fine\", async () => {})\n"

function git(cwd, ...args) {
  return execFileSync('/usr/bin/git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' })
}

async function makeProject(parent) {
  const folder = join(await realpath(parent), 'project')
  await mkdir(join(folder, 'tests'), { recursive: true })
  await mkdir(join(folder, 'node_modules', '@playwright', 'test'), { recursive: true })
  await writeFile(join(folder, 'node_modules', '@playwright', 'test', 'cli.js'), '// stand-in\n')
  await writeFile(join(folder, '.gitignore'), 'node_modules/\n')
  await writeFile(join(folder, 'tests', 'a.spec.mjs'), SPEC)
  await writeFile(join(folder, 'tests', 'plain.mjs'), 'export const x = 1\n')
  git(folder, 'init', '-q')
  git(folder, 'add', '.')
  git(folder, 'commit', '-q', '-m', 'tests')
  return folder
}

function fakeRunner() {
  const seen = []
  return { seen, runSpec: async options => { seen.push(options); return { status: 'passed', tests: [{ test: 'works', status: 'passed' }] } } }
}

test('the folder is listed from its files, and a bad folder is explained', async () => {
  const site = await startConsole()
  try {
    const folder = await makeProject(await mkdtemp(join(tmpdir(), 'testy-project-')))
    const scan = (await site.call('POST', '/api/projects/scan', { folder })).json()
    assert.equal(scan.git.ok, true)
    assert.deepEqual(scan.files, [{ file: 'tests/a.spec.mjs', tests: ['works', "it's fine"] }])
    for (const bad of ['relative/path', '', undefined, 5, '/definitely/not/here', join(folder, 'tests', 'a.spec.mjs'), `${folder}\0x`]) {
      assert.equal((await site.call('POST', '/api/projects/scan', { folder: bad })).status, 400, String(bad))
    }
    const plain = await realpath(await mkdtemp(join(tmpdir(), 'testy-plain-')))
    const notGit = (await site.call('POST', '/api/projects/scan', { folder: plain })).json()
    assert.equal(notGit.git.ok, false)
    assert.match(notGit.git.reason, /not a Git project/)
  } finally { await site.close() }
})

test('only test files in the last commit are listed or accepted, since the copy has nothing else', async () => {
  const runner = fakeRunner()
  const site = await startConsole({ deps: { runSpec: runner.runSpec, gapMs: 1 } })
  try {
    const folder = await makeProject(await mkdtemp(join(tmpdir(), 'testy-project-')))
    await mkdir(join(folder, 'ignored'), { recursive: true })
    await writeFile(join(folder, '.gitignore'), 'node_modules/\nignored/\n')
    await writeFile(join(folder, 'ignored', 'hidden.spec.mjs'), SPEC)
    await writeFile(join(folder, 'tests', 'untracked.spec.mjs'), SPEC)
    await writeFile(join(folder, 'tests', 'staged.spec.mjs'), SPEC)
    git(folder, 'add', 'tests/staged.spec.mjs')
    const scan = (await site.call('POST', '/api/projects/scan', { folder })).json()
    assert.deepEqual(scan.files.map(item => item.file), ['tests/a.spec.mjs'])
    for (const file of ['ignored/hidden.spec.mjs', 'tests/untracked.spec.mjs', 'tests/staged.spec.mjs']) {
      assert.equal((await site.call('POST', '/api/project-tests', { folder, file, repetitions: 3, confirmed: true })).status, 400, file)
    }
    assert.equal(runner.seen.length, 0)
  } finally { await site.close() }
})

test('a committed test file whose name has spaces or accents is still listed', async () => {
  const site = await startConsole()
  try {
    const folder = await makeProject(await mkdtemp(join(tmpdir(), 'testy-project-')))
    await writeFile(join(folder, 'tests', 'caf\u00e9 menu.spec.mjs'), SPEC)
    git(folder, 'add', '.')
    git(folder, 'commit', '-q', '-m', 'more')
    const scan = (await site.call('POST', '/api/projects/scan', { folder })).json()
    assert.deepEqual(scan.files.map(item => item.file), ['tests/a.spec.mjs', 'tests/caf\u00e9 menu.spec.mjs'])
  } finally { await site.close() }
})

test('a project test runs in an isolated worktree and leaves the original folder as it was', async () => {
  const runner = fakeRunner()
  const site = await startConsole({ deps: { runSpec: runner.runSpec, gapMs: 1 } })
  try {
    const folder = await makeProject(await mkdtemp(join(tmpdir(), 'testy-project-')))
    const before = git(folder, 'status', '--porcelain=v1', '--ignored')
    const request = { folder, file: 'tests/a.spec.mjs', repetitions: 3, confirmed: true }
    assert.equal((await site.call('POST', '/api/project-tests', { ...request, confirmed: false })).status, 400)
    assert.equal((await site.call('POST', '/api/project-tests', { ...request, file: 'tests/plain.mjs' })).status, 400)
    assert.equal((await site.call('POST', '/api/project-tests', { ...request, file: '../../etc/passwd' })).status, 400)
    assert.equal((await site.call('POST', '/api/project-tests', { ...request, repetitions: 2 })).status, 400)
    assert.equal(runner.seen.length, 0)
    const { id } = (await site.call('POST', '/api/project-tests', request)).json()
    const job = await waitFor(async () => { const found = (await site.call('GET', `/api/jobs/${id}`)).json(); return found.status === 'done' && found }, 'the project test')
    await idle(site)
    assert.equal(runner.seen.length, 3)
    assert.ok(runner.seen.every(call => call.cwd.startsWith(site.api.ctx.jobs.dir(id)) && !call.cwd.startsWith(folder)), 'every run happens in the copy')
    assert.equal(job.summary.verdict, 'steady-pass')
    assert.equal(git(folder, 'worktree', 'list').trim().split('\n').length, 1, 'the copy is removed again')
    assert.equal(git(folder, 'status', '--porcelain=v1', '--ignored'), before, 'the original folder is unchanged')
  } finally { await site.close() }
})

test('the nearest Playwright settings file in the copy reaches the run, and none is passed when there is none', async () => {
  const runner = fakeRunner()
  const site = await startConsole({ deps: { runSpec: runner.runSpec, gapMs: 1 } })
  try {
    const folder = await makeProject(await mkdtemp(join(tmpdir(), 'testy-project-')))
    await writeFile(join(folder, 'playwright.config.mjs'), 'export default {}\n')
    await writeFile(join(folder, 'tests', 'playwright.config.mjs'), 'export default {}\n')
    git(folder, 'add', '.')
    git(folder, 'commit', '-q', '-m', 'settings')
    const request = { folder, file: 'tests/a.spec.mjs', repetitions: 3, confirmed: true }
    const first = (await site.call('POST', '/api/project-tests', request)).json()
    await waitFor(async () => (await site.call('GET', `/api/jobs/${first.id}`)).json().status === 'done', 'the first project test')
    await idle(site)
    assert.equal(runner.seen.length, 3)
    const work = join(site.api.ctx.jobs.dir(first.id), 'work')
    assert.ok(runner.seen.every(call => call.config === join(work, 'tests', 'playwright.config.mjs')), 'the nearest file is passed to every run')
    git(folder, 'rm', '-q', 'tests/playwright.config.mjs', 'playwright.config.mjs')
    git(folder, 'commit', '-q', '-m', 'no settings')
    const second = (await site.call('POST', '/api/project-tests', request)).json()
    await waitFor(async () => (await site.call('GET', `/api/jobs/${second.id}`)).json().status === 'done', 'the second project test')
    await idle(site)
    assert.equal(runner.seen.length, 6)
    assert.ok(runner.seen.slice(3).every(call => call.config === null), 'no settings file is passed')
  } finally { await site.close() }
})

test('a shift that is alive blocks a project test with one plain sentence', async () => {
  const runner = fakeRunner()
  const site = await startConsole({ deps: { runSpec: runner.runSpec, gapMs: 1 } })
  try {
    const folder = await makeProject(await mkdtemp(join(tmpdir(), 'testy-project-')))
    savedShift(site.runsDir, 'terminal', { alive: true })
    const answer = await site.call('POST', '/api/project-tests', { folder, file: 'tests/a.spec.mjs', repetitions: 3, confirmed: true })
    assert.equal(answer.status, 409)
    assert.equal(answer.json().error, 'A shift is already running. Wait for it to finish.')
    assert.equal(runner.seen.length, 0)
  } finally { await site.close() }
})

test('a project without Playwright installed is explained and its copy is removed', async () => {
  const runner = fakeRunner()
  const site = await startConsole({ deps: { runSpec: runner.runSpec, gapMs: 1 } })
  try {
    const folder = await makeProject(await mkdtemp(join(tmpdir(), 'testy-project-')))
    await writeFile(join(folder, 'node_modules', '@playwright', 'test', 'cli.js'), '// stand-in\n')
    execFileSync('/bin/rm', ['-r', join(folder, 'node_modules')])
    const { id } = (await site.call('POST', '/api/project-tests', { folder, file: 'tests/a.spec.mjs', repetitions: 3, confirmed: true })).json()
    const job = await waitFor(async () => { const found = (await site.call('GET', `/api/jobs/${id}`)).json(); return found.status === 'error' && found }, 'the explanation')
    assert.match(job.error, /npm install/)
    await idle(site)
    assert.equal(runner.seen.length, 0)
    assert.equal(git(folder, 'worktree', 'list').trim().split('\n').length, 1)
  } finally { await site.close() }
})
