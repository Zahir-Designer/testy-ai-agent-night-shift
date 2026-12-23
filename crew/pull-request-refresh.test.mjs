import test from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { guard } from './roles/gatekeeper.mjs'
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
const NOT_ANALYSED = /SonarQube has not analysed this pull request yet/

// A world where a verified patch is already published (the pull request says SonarQube has not analysed it yet).
async function inPublishedWorld(body) {
  const world = makeRepoWorld()
  const runs = mkdtempSync(join(tmpdir(), 'testy-refresh-'))
  try {
    const store = createStore(join(runs, 'shift'))
    store.writeJson('steps/p001/investigator/early-check.json', { key: 'p001/investigator/early-check', value: FINDING })
    const dir = join(runs, 'edit')
    await prepareWorkspace(world.repoRoot, dir)
    appendFileSync(join(dir, 'patched', PATH), '// repaired\n')
    store.writeText('patches/c0001-early-check.diff', await createPatch(dir))
    store.writeJson('patches/c0001-early-check.json', { id: 'c0001-early-check', suspect: 'early-check', patrol: 1, file: PATH })
    store.writeJson('patches/c0001-early-check.status.json', VERIFIED)
    const contextFor = (patrol, reading) => {
      const messages = []
      const ctx = {
        repoRoot: world.repoRoot, store, ledger: createLedger(store), signal: undefined, patrol, workDir: join(runs, 'shift', 'work'), log: (role, message) => messages.push(`${role}: ${message}`),
        state: { patrols: Array.from({ length: patrol }, (_, index) => ({ n: index + 1, ...(index + 1 < patrol ? { endedAt: '2026-12-23T01:30:00.000Z' } : {}) })) },
        config: { publish: true, sonarWaitMs: 10, sonarPollMs: 5 },
        deps: { github: world.github, readGate: async () => ({ status: 'passed', reason: 'main is passed' }), readPullRequestGate: async () => reading }
      }
      return { ctx, messages }
    }
    await publish(contextFor(1).ctx)
    assert.match(world.pullRequests()[0].body, NOT_ANALYSED)
    return await body({ world, contextFor })
  } finally {
    world.cleanup()
    rmSync(runs, { recursive: true, force: true })
  }
}

const editCalls = world => world.ghCalls().filter(call => call[0] === 'pr' && call[1] === 'edit')
const PASSED = { status: 'passed', reason: 'SonarQube analysed the pushed commit and its gate is OK.' }
const FAILED = { status: 'failed', reason: 'The gate of the pull request is ERROR.', failedConditions: ['new_violations'], issues: [{ rule: 'js:S1', severity: 'MAJOR', file: PATH, line: 3, message: 'Remove this.' }] }

test('a result for the pushed commit updates the pull request text in the same round', () => inPublishedWorld(async ({ world, contextFor }) => {
  const { ctx } = contextFor(1, PASSED)
  await guard(ctx)
  const [pull] = world.pullRequests()
  assert.doesNotMatch(pull.body, NOT_ANALYSED)
  assert.match(pull.body, /\*\*passed\.\*\* SonarQube analysed the pushed commit/)
  assert.match(pull.body, /SonarQube passed this pull request/)
  assert.equal(editCalls(world).length, 1)
}))

test('a failed result and its issues reach the pull request text', () => inPublishedWorld(async ({ world, contextFor }) => {
  await guard(contextFor(1, FAILED).ctx)
  const [pull] = world.pullRequests()
  assert.match(pull.body, /\*\*failed\.\*\*/)
  assert.match(pull.body, /Failed conditions: new_violations/)
  assert.match(pull.body, /js:S1 \(MAJOR\)/)
}))

test('the same result in the next round, or after a restart in the same round, makes no second edit', () => inPublishedWorld(async ({ world, contextFor }) => {
  await guard(contextFor(1, PASSED).ctx)
  await guard(contextFor(1, PASSED).ctx)
  await guard(contextFor(2, PASSED).ctx)
  assert.equal(editCalls(world).length, 1)
}))

test('a result that is still unknown does not edit the text', () => inPublishedWorld(async ({ world, contextFor }) => {
  await guard(contextFor(1, { status: 'unknown', reason: 'no analysis yet' }).ctx)
  assert.equal(editCalls(world).length, 0)
  assert.match(world.pullRequests()[0].body, NOT_ANALYSED)
}))

test('a failed edit does not fail the round, and the next round tries again', () => inPublishedWorld(async ({ world, contextFor }) => {
  const saved = world.pullRequests()
  writeFileSync(join(world.ghDir, 'gh-state.json'), JSON.stringify({ pullRequests: [] }))
  const first = contextFor(1, PASSED)
  const result = await guard(first.ctx)
  assert.equal(result.patches['early-check'].disposition, 'ready-for-review')
  assert.ok(first.messages.some(message => /^Gatekeeper: .*could not be updated/.test(message)), first.messages.join('\n'))
  writeFileSync(join(world.ghDir, 'gh-state.json'), JSON.stringify({ pullRequests: saved }))
  await guard(contextFor(2, PASSED).ctx)
  assert.doesNotMatch(world.pullRequests()[0].body, NOT_ANALYSED)
}))

test('with publishing off the pull request text is never touched', () => inPublishedWorld(async ({ world, contextFor }) => {
  const { ctx } = contextFor(1, PASSED)
  ctx.config = { publish: false }
  await guard(ctx)
  assert.equal(editCalls(world).length, 0)
}))
