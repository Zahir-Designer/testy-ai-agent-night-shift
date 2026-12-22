import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { findingId } from './finding-id.mjs'
import { guard } from './roles/gatekeeper.mjs'
import { readPullRequestGate } from './sonar-pull-request.mjs'
import { SUSPECTS } from './suspects.mjs'
import { createLedger, createStore } from './store.mjs'

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url))
const COMMIT = 'a'.repeat(40)
const OLD_COMMIT = 'b'.repeat(40)
const ENV = { SONAR_PROJECT_KEY: 'team_testy', SONAR_TOKEN: 'secret-token-value' }
const json = body => ({ ok: true, json: async () => body })

// A fake SonarQube: `analysis` is what it knows about pull request 7, and may change between requests.
function sonar(analysis) {
  const urls = []
  const fetchImpl = async (url, options) => {
    urls.push({ url, headers: options.headers })
    const current = typeof analysis === 'function' ? analysis(urls.length) : analysis
    if (current?.httpStatus) return { ok: false, status: current.httpStatus }
    if (url.includes('project_pull_requests')) return json({ pullRequests: current ? [{ key: '7', analysisDate: '2026-12-23T10:00:00+0000', commit: { sha: current.sha }, status: { qualityGateStatus: current.gate } }] : [] })
    if (url.includes('qualitygates')) return json({ projectStatus: { status: current.gate, conditions: [{ status: 'ERROR', metricKey: 'new_violations' }, { status: 'OK', metricKey: 'other' }] } })
    const issues = current.issues ?? []
    return json({ total: issues.length, issues, facets: [{ property: 'severities', values: [{ val: 'MAJOR', count: issues.length }] }] })
  }
  return { fetchImpl, urls }
}

// A clock the test moves by hand, so waiting costs no real time.
function clock() {
  let time = 0
  return { now: () => time, pause: async ms => { time += ms } }
}

const read = (fake, extra = {}) => readPullRequestGate({ env: ENV, fetchImpl: fake.fetchImpl, pullRequest: 7, commit: COMMIT, waitMs: 1000, pollMs: 250, ...clock(), ...extra })
const ISSUE = { rule: 'javascript:S1481', severity: 'MAJOR', component: 'team_testy:sample/early-check.spec.mjs', line: 12, message: 'Remove this unused variable.' }

test('passed when SonarQube finished analysing exactly the pushed commit and its gate is OK', async () => {
  const fake = sonar({ sha: COMMIT, gate: 'OK' })
  const result = await read(fake)
  assert.equal(result.status, 'passed')
  assert.deepEqual([result.commit, result.pullRequest], [COMMIT, 7])
  assert.ok(fake.urls.some(call => /project_status\?projectKey=team_testy&pullRequest=7$/.test(call.url)), 'the pull request\'s own gate is read, not the one of main')
  assert.ok(fake.urls.every(call => call.headers.Authorization === 'Bearer secret-token-value'))
  assert.equal(JSON.stringify(result).includes('secret-token-value'), false)
})

test('failed, with the open issues of the pull request, when its own gate fails', async () => {
  const result = await read(sonar({ sha: COMMIT, gate: 'ERROR', issues: [ISSUE] }))
  assert.equal(result.status, 'failed')
  assert.deepEqual(result.failedConditions, ['new_violations'])
  assert.deepEqual(result.issues, [{ rule: 'javascript:S1481', severity: 'MAJOR', file: 'sample/early-check.spec.mjs', line: 12, message: 'Remove this unused variable.' }])
  assert.deepEqual(result.openIssues, { total: 1, bySeverity: { MAJOR: 1 } })
})

test('unknown, and on hold, when SonarQube has no analysis for the pull request after the bounded wait', async () => {
  const fake = sonar(null)
  const result = await read(fake)
  assert.equal(result.status, 'unknown')
  assert.match(result.reason, /no analysis for pull request 7/)
  assert.match(result.reason, /Waited 1s/)
  assert.ok(fake.urls.length >= 2 && fake.urls.length <= 5, `looked ${fake.urls.length} times, then gave up`)
})

test('unknown when the analysis found is for an older commit than the one that was pushed', async () => {
  const result = await read(sonar({ sha: OLD_COMMIT, gate: 'OK' }))
  assert.equal(result.status, 'unknown')
  assert.match(result.reason, /bbbbbbbb, not the pushed commit aaaaaaaa/)
})

test('unknown while the analysis is unfinished, whatever the gate of the old commit said', async () => {
  for (const gate of [undefined, 'NONE']) {
    const result = await read(sonar({ sha: COMMIT, gate }))
    assert.equal(result.status, 'unknown', String(gate))
    assert.match(result.reason, /not finished analysing/)
  }
})

test('the result is taken as soon as the analysis for the pushed commit appears', async () => {
  const fake = sonar(call => (call < 3 ? { sha: OLD_COMMIT, gate: 'OK' } : { sha: COMMIT, gate: 'ERROR', issues: [ISSUE] }))
  const result = await read(fake, { waitMs: 60_000 })
  assert.equal(result.status, 'failed')
  assert.equal(result.commit, COMMIT)
})

test('a SonarQube that cannot be read is unknown, never failed and never passed', async () => {
  const result = await read(sonar({ httpStatus: 500 }))
  assert.equal(result.status, 'unknown')
  assert.match(result.reason, /HTTP 500/)
  const offline = await read({ fetchImpl: async () => { throw new Error('getaddrinfo ENOTFOUND') }, urls: [] })
  assert.equal(offline.status, 'unknown')
})

test('not-configured without a project key, and a stop request ends the wait at once', async () => {
  assert.equal((await readPullRequestGate({ env: {}, pullRequest: 7, commit: COMMIT, waitMs: 1000, pollMs: 10 })).status, 'not-configured')
  const controller = new AbortController()
  controller.abort()
  const fake = sonar(null)
  const result = await read(fake, { signal: controller.signal })
  assert.equal(result.status, 'unknown')
  assert.equal(fake.urls.length, 1)
})

// ---- the Gatekeeper's decision with publishing on ----

const SUSPECT = SUSPECTS.find(suspect => suspect.id === 'early-check')

function gatekeeperWorld(reading, { mainGate = 'passed' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'testy-gatekeeper-'))
  const store = createStore(dir)
  const id = findingId(REPO_ROOT, SUSPECT)
  store.writeJson('patches/c0001-early-check.json', { id: 'c0001-early-check', suspect: 'early-check' })
  store.writeJson('patches/c0001-early-check.status.json', { status: 'verified' })
  store.writeJson(`publish/${id}.json`, { findingId: id, suspect: 'early-check', branch: `testy/${id}`, patchId: 'c0001-early-check', commit: COMMIT, pushedAt: 'x', pullRequest: { number: 7, url: 'https://github.com/acme/expenses/pull/7', state: 'OPEN' } })
  const asked = []
  const ctx = {
    repoRoot: REPO_ROOT, store, ledger: createLedger(store), patrol: 2, log: () => {}, signal: undefined,
    config: { publish: true, sonarWaitMs: 1000, sonarPollMs: 100 }, deps: {
      github: { enabled: true, repo: 'acme/expenses', base: 'main' },
      readGate: async () => ({ status: mainGate, reason: `main is ${mainGate}` }),
      readPullRequestGate: async options => { asked.push(options); return reading(asked.length) }
    }
  }
  return { ctx, store, id, asked, cleanup: () => rmSync(dir, { recursive: true, force: true }) }
}

async function decide(reading, options) {
  const world = gatekeeperWorld(reading, options)
  try {
    const result = await guard(world.ctx)
    return { result, saved: world.store.readJson(`publish/${world.id}.sonar.json`), asked: world.asked }
  } finally {
    world.cleanup()
  }
}

test('the quality gate of main never clears a repair: only its own pull request result does', async () => {
  const unknown = await decide(() => ({ status: 'unknown', reason: 'no analysis yet' }), { mainGate: 'passed' })
  assert.equal(unknown.result.gate, 'passed')
  assert.equal(unknown.result.patches['early-check'].disposition, 'held')
  assert.match(unknown.result.patches['early-check'].why, /no result for the pushed commit|SonarQube says unknown/)
  const passed = await decide(() => ({ status: 'passed', reason: 'ok' }), { mainGate: 'failed' })
  assert.equal(passed.result.patches['early-check'].disposition, 'ready-for-review')
  assert.deepEqual([passed.asked[0].pullRequest, passed.asked[0].commit, passed.asked[0].waitMs, passed.asked[0].pollMs], [7, COMMIT, 1000, 100])
})

test('a failed pull request is recorded with its issues, and stays held', async () => {
  const failed = await decide(() => ({ status: 'failed', reason: 'gate ERROR', issues: [{ rule: 'x', severity: 'MAJOR', file: 'f', line: 1, message: 'm' }] }))
  assert.equal(failed.result.patches['early-check'].disposition, 'held')
  assert.equal(failed.saved.status, 'failed')
  assert.equal(failed.saved.commit, COMMIT)
  assert.equal(failed.saved.issues.length, 1)
})

test('a later unknown reading does not erase a failed one for the same commit', async () => {
  const world = gatekeeperWorld(call => (call === 1 ? { status: 'failed', reason: 'gate ERROR', issues: [] } : { status: 'unknown', reason: 'could not be read' }))
  try {
    await guard(world.ctx)
    world.ctx.patrol = 3
    await guard(world.ctx)
    assert.equal(world.store.readJson(`publish/${world.id}.sonar.json`).status, 'failed')
  } finally {
    world.cleanup()
  }
})

test('with publishing off the gate decides as before, and no pull request is read', async () => {
  const world = gatekeeperWorld(() => assert.fail('must not be read'))
  world.ctx.config = { publish: false }
  try {
    const result = await guard(world.ctx)
    assert.equal(result.patches['early-check'].disposition, 'ready-for-review')
    assert.equal(world.asked.length, 0)
  } finally {
    world.cleanup()
  }
})
