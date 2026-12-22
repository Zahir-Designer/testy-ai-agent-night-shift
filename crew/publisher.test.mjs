import test from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createGh, createGit } from './github.mjs'
import { findingId } from './finding-id.mjs'
import { publish } from './roles/publisher.mjs'
import { SUSPECTS } from './suspects.mjs'
import { createLedger, createStore } from './store.mjs'
import { makeRepoWorld } from './test-support/publish-world.mjs'
import { createPatch, prepareWorkspace } from './workspace.mjs'

const SUSPECT = SUSPECTS.find(suspect => suspect.id === 'early-check')
const PATH = `sample/${SUSPECT.file}`
const FINDING = {
  cause: 'early-check', reason: 'The test looked before the app finished saving.', startedAt: '2026-12-23T01:00:00.000Z', finishedAt: '2026-12-23T01:10:00.000Z',
  failingLines: [9], cleanRuns: [{ clean: false }, { clean: true }],
  counts: [{ setup: 'alone', test: 'reject is saved and shown as Rejected', attempts: 6, passed: 3, failed: 3 }]
}
const VERIFIED = { status: 'verified', reasons: [], fixed: { passed: 20, total: 20 }, broken: { caught: 3, total: 3 } }

async function inWorld(body) {
  const world = makeRepoWorld()
  const runs = mkdtempSync(join(tmpdir(), 'testy-publisher-runs-'))
  try {
    return await body(world, runs)
  } finally {
    world.cleanup()
    rmSync(runs, { recursive: true, force: true })
  }
}

// A saved, verified patch: Tirion's edit made in the real copy of sample/ and turned into a diff by the real code.
async function savePatch(store, world, runs, { number, edits }) {
  const dir = join(runs, `edit-${number}`)
  await prepareWorkspace(world.repoRoot, dir)
  for (const [file, line] of edits) appendFileSync(join(dir, 'patched', file), line)
  const id = `c000${number}-early-check`
  store.writeText(`patches/${id}.diff`, await createPatch(dir))
  store.writeJson(`patches/${id}.json`, { id, suspect: 'early-check', patrol: 1, file: PATH })
  store.writeJson(`patches/${id}.status.json`, VERIFIED)
  return id
}

function makeContext(world, runs, { patrol = 1, storeWrap } = {}) {
  const base = createStore(join(runs, 'shift'))
  const store = storeWrap ? storeWrap(base) : base
  base.writeJson('steps/p001/investigator/early-check.json', { key: 'p001/investigator/early-check', value: FINDING })
  const controller = new AbortController()
  const messages = []
  const ctx = {
    repoRoot: world.repoRoot, store, ledger: createLedger(store), signal: controller.signal, patrol, workDir: join(runs, 'shift', 'work'),
    state: { patrols: Array.from({ length: patrol }, (_, index) => ({ n: index + 1, ...(index + 1 < patrol ? { endedAt: '2026-12-23T01:30:00.000Z' } : {}) })) }, config: { publish: true }, deps: { github: world.github }, log: (role, message) => messages.push(`${role}: ${message}`)
  }
  return { ctx, base, controller, messages }
}

test('a verified patch gets its own testy branch, one commit, and one draft pull request', () => inWorld(async (world, runs) => {
  const { ctx, base } = makeContext(world, runs)
  await savePatch(base, world, runs, { number: 1, edits: [[PATH, '// repaired\n']] })
  const mainBefore = world.remoteGit('rev-parse', 'main')
  const workingTreeBefore = readFileSync(join(world.repoRoot, PATH), 'utf8')

  assert.deepEqual(await publish(ctx), { 'shared-claim': 'not-published', 'early-check': 'published', 'app-bug': 'not-published' })

  const branch = `testy/${findingId(world.repoRoot, SUSPECT)}`
  assert.match(branch, /^testy\/early-check-[0-9a-f]{8}$/)
  assert.deepEqual(world.remoteBranches().sort(), ['main', branch])
  assert.equal(world.remoteGit('rev-parse', 'main'), mainBefore, 'main was not touched')
  assert.equal(world.commitsAhead(branch), 1)
  assert.equal(world.remoteGit('diff-tree', '--no-commit-id', '--name-only', '-r', branch).trim(), PATH, 'the commit holds only the test file')
  assert.match(world.remoteGit('show', '-s', '--format=%an', branch), /TESTY/)
  assert.equal(world.remoteGit('show', `${branch}:${PATH}`).endsWith('// repaired'), true)
  assert.equal(world.git('status', '--porcelain'), '', 'the developer\'s working folder is untouched')
  assert.equal(world.git('rev-parse', '--abbrev-ref', 'HEAD'), 'main')
  assert.equal(readFileSync(join(world.repoRoot, PATH), 'utf8'), workingTreeBefore)

  const [pull] = world.pullRequests()
  assert.equal(world.pullRequests().length, 1)
  assert.deepEqual([pull.isDraft, pull.head, pull.base], [true, branch, 'main'])
  const headings = [...pull.body.matchAll(/^## (.+)$/gm)].map(match => match[1])
  assert.deepEqual(headings, ['What failed and how often', 'Why', 'What changed', 'The proof', 'SonarQube result', 'What you should do'])
  assert.match(pull.body, /placed there on purpose/)
  assert.match(pull.body, /passed 20 of 20 repeated runs/)
  assert.match(pull.body, /Reject button was deliberately broken/)
  const saved = base.readJson(`publish/${findingId(world.repoRoot, SUSPECT)}.json`)
  assert.equal(saved.pullRequest.number, 1)
  assert.equal(saved.commit, world.remoteGit('rev-parse', branch))
  const commands = world.ghCalls().map(call => call.slice(0, 2).join(' '))
  assert.deepEqual(commands.filter(command => command !== 'pr list'), ['pr create'])
  assert.equal(JSON.stringify(world.ghCalls()).includes('merge'), false)
}))

test('a second round with nothing new repeats no branch, commit, push or pull request', () => inWorld(async (world, runs) => {
  const { ctx, base } = makeContext(world, runs)
  await savePatch(base, world, runs, { number: 1, edits: [[PATH, '// repaired\n']] })
  await publish(ctx)
  await publish(makeContext(world, runs, { patrol: 2 }).ctx)
  const branch = `testy/${findingId(world.repoRoot, SUSPECT)}`
  assert.equal(world.commitsAhead(branch), 1)
  assert.equal(world.pullRequests().length, 1)
  assert.deepEqual(world.ghCalls().map(call => call.slice(0, 2).join(' ')).filter(command => command !== 'pr list'), ['pr create'], 'the pull request text did not change, so it was not edited')
}))

// A kill is simulated by refusing the n-th save of the publication record, after the work that came before it was done.
const RESTART_POINTS = [[1, 'after the commit was made, before it was saved'], [2, 'after the push, before it was saved'], [3, 'after the pull request was opened, before its reference was saved']]
for (const [crashAt, when] of RESTART_POINTS) {
  test(`a restart ${when} leaves one branch, one commit and one pull request`, () => inWorld(async (world, runs) => {
    let saves = 0
    const killed = makeContext(world, runs, {
      storeWrap: store => ({ ...store, writeJson(path, value) {
        if (/^publish\/[^/]+\.json$/.test(path) && !path.endsWith('.sonar.json') && ++saves === crashAt) {
          killed.controller.abort()
          throw new Error('killed')
        }
        return store.writeJson(path, value)
      } })
    })
    await savePatch(killed.base, world, runs, { number: 1, edits: [[PATH, '// repaired\n']] })
    await assert.rejects(publish(killed.ctx), /killed/)

    const restarted = makeContext(world, runs)
    assert.deepEqual((await publish(restarted.ctx))['early-check'], 'published')
    const branch = `testy/${findingId(world.repoRoot, SUSPECT)}`
    assert.deepEqual(world.remoteBranches().sort(), ['main', branch])
    assert.equal(world.commitsAhead(branch), 1, 'no second commit')
    assert.equal(world.git('rev-parse', branch), world.remoteGit('rev-parse', branch), 'the local and remote branch agree')
    assert.equal(world.pullRequests().length, 1, 'no second pull request')
    assert.equal(world.ghCalls().filter(call => call[1] === 'create').length, 1)
    assert.equal(restarted.base.readJson(`publish/${findingId(world.repoRoot, SUSPECT)}.json`).pullRequest.number, 1)
  }))
}

test('a pull request that exists although gh failed to report it is found and reused in the next round', () => inWorld(async (world, runs) => {
  const first = makeContext(world, runs)
  await savePatch(first.base, world, runs, { number: 1, edits: [[PATH, '// repaired\n']] })
  world.dieAfterNextCreate()
  assert.equal((await publish(first.ctx))['early-check'], 'error')
  assert.equal(world.pullRequests().length, 1, 'gh did create it')
  const second = makeContext(world, runs, { patrol: 2 })
  const outcome = await publish(second.ctx)
  assert.equal(outcome['early-check'], 'published', readFileSync(join(runs, 'shift', 'patrols/p002/publisher.json'), 'utf8'))
  assert.equal(world.pullRequests().length, 1)
  assert.equal(world.ghCalls().filter(call => call[1] === 'create').length, 1)
  assert.equal(second.base.readJson(`publish/${findingId(world.repoRoot, SUSPECT)}.json`).pullRequest.number, 1)
}))

test('a second verified patch updates the same branch and the same pull request', () => inWorld(async (world, runs) => {
  const first = makeContext(world, runs)
  await savePatch(first.base, world, runs, { number: 1, edits: [[PATH, '// repaired\n']] })
  await publish(first.ctx)
  await savePatch(first.base, world, runs, { number: 2, edits: [[PATH, '// repaired\n'], [PATH, '// and fixed what SonarQube found\n']] })
  const second = makeContext(world, runs, { patrol: 2 })
  await publish(second.ctx)
  const branch = `testy/${findingId(world.repoRoot, SUSPECT)}`
  assert.equal(world.commitsAhead(branch), 2, 'a second commit on top of the first')
  assert.equal(world.remoteGit('rev-list', '--merges', '--count', branch), '0')
  assert.equal(world.pullRequests().length, 1)
  assert.equal(world.remoteGit('show', `${branch}:${PATH}`).endsWith('// and fixed what SonarQube found'), true)
  assert.equal(world.ghCalls().filter(call => call[1] === 'edit').length, 1, `the pull request text was refreshed: ${JSON.stringify(world.ghCalls().map(call => call.slice(0, 3)))}`)
  assert.match(world.pullRequests()[0].body, /and fixed what SonarQube found/)
}))

test('a pull request somebody closed is left alone', () => inWorld(async (world, runs) => {
  const first = makeContext(world, runs)
  await savePatch(first.base, world, runs, { number: 1, edits: [[PATH, '// repaired\n']] })
  await publish(first.ctx)
  const state = JSON.parse(readFileSync(join(world.ghDir, 'gh-state.json'), 'utf8'))
  state.pullRequests[0].state = 'CLOSED'
  writeFileSync(join(world.ghDir, 'gh-state.json'), JSON.stringify(state))
  await savePatch(first.base, world, runs, { number: 2, edits: [[PATH, '// repaired\n'], [PATH, '// more\n']] })
  const second = makeContext(world, runs, { patrol: 2 })
  assert.equal((await publish(second.ctx))['early-check'], 'closed')
  assert.equal(world.commitsAhead(`testy/${findingId(world.repoRoot, SUSPECT)}`), 1)
  assert.equal(world.pullRequests().length, 1)
}))

test('nothing is pushed or opened when publishing is off, or when the patch did not pass the Verifier', () => inWorld(async (world, runs) => {
  const off = makeContext(world, runs)
  off.ctx.config = { publish: false }
  await savePatch(off.base, world, runs, { number: 1, edits: [[PATH, '// repaired\n']] })
  assert.deepEqual(await publish(off.ctx), { publishing: 'off' })
  assert.match(off.base.readJson('publish/state.json').reason, /Publishing is off: this shift was not started with --publish/)
  const unset = makeContext(world, runs)
  unset.ctx.deps = { github: { enabled: false, reason: 'TESTY_GITHUB_REPO is not set' } }
  assert.deepEqual(await publish(unset.ctx), { publishing: 'off' })
  assert.match(unset.base.readJson('publish/state.json').reason, /Publishing is off: TESTY_GITHUB_REPO is not set\./)

  const rejected = makeContext(world, runs)
  rejected.base.writeJson('patches/c0001-early-check.status.json', { status: 'rejected', reasons: ['x'] })
  assert.equal((await publish(rejected.ctx))['early-check'], 'not-published')
  assert.deepEqual(world.remoteBranches(), ['main'])
  assert.equal(world.ghCalls().length, 0)
}))

test('a verified patch that touches any other file is never published', () => inWorld(async (world, runs) => {
  const { ctx, base } = makeContext(world, runs)
  await savePatch(base, world, runs, { number: 1, edits: [[PATH, '// repaired\n'], ['sample/support/app.mjs', '// not allowed\n']] })
  const result = await publish(ctx)
  assert.equal(result['early-check'], 'error')
  assert.deepEqual(world.remoteBranches(), ['main'])
  assert.match(readFileSync(join(runs, 'shift', 'patrols/p001/publisher.json'), 'utf8'), /not only sample\/early-check\.spec\.mjs/)
}))

test('the Git and GitHub helpers cannot push to main, force push, or merge', () => inWorld(async world => {
  const settings = world.github
  const git = createGit({ repoRoot: world.repoRoot, settings, tempDir: world.dir })
  const tip = world.git('rev-parse', 'main')
  for (const branch of ['main', 'testy/../main', 'testy/..', 'other', '']) await assert.rejects(git.push(branch, tip), /only pushes one commit to one testy\/ branch/, branch)
  const gh = createGh({ repoRoot: world.repoRoot, settings })
  assert.deepEqual(Object.keys(gh).sort(), ['createDraft', 'editBody', 'findPullRequests', 'isSignedIn'])
  assert.deepEqual(world.remoteBranches(), ['main'])
}))
