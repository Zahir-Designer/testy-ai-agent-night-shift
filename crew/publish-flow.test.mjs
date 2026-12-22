import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defaultDeps, runShift } from './shift.mjs'
import { readPullRequestGate } from './sonar-pull-request.mjs'
import { startFakeSonar } from './test-support/fake-sonar.mjs'
import { makeRepoWorld } from './test-support/publish-world.mjs'
import { tirionSettings } from './tirion.mjs'

const FAKE_PLAYWRIGHT = fileURLToPath(new URL('./test-support/fake-playwright.mjs', import.meta.url))
const FAKE_TIRION = fileURLToPath(new URL('./test-support/fake-tirion.mjs', import.meta.url))
const ISSUE = { rule: 'javascript:S1481', severity: 'MAJOR', component: 'team_testy:sample/x.spec.mjs', line: 5, message: 'Remove this unused variable.' }

// The fake Playwright and the real runner read these from the environment of this test process.
const scratch = mkdtempSync(join(tmpdir(), 'testy-flow-'))
process.env.TESTY_PLAYWRIGHT_CLI = FAKE_PLAYWRIGHT
process.env.FAKE_PW_LOG = join(scratch, 'pw.log')
test.after(() => rmSync(scratch, { recursive: true, force: true }))

// SonarQube fails a pull request's first commit and passes any later one, as it would after a good follow-up repair.
function sonarFor(world) {
  return pullRequestKey => {
    const pull = world.pullRequests().find(item => String(item.number) === pullRequestKey)
    if (!pull) return null
    const ahead = world.commitsAhead(pull.head)
    return { sha: world.remoteGit('rev-parse', pull.head), gate: ahead === 1 ? 'ERROR' : 'OK', issues: ahead === 1 ? [ISSUE] : [] }
  }
}

async function runTwoRounds(tirionMode) {
  const world = makeRepoWorld()
  const sonar = await startFakeSonar(sonarFor(world))
  const runsDir = join(scratch, `runs-${tirionMode}`)
  const tirionLog = join(scratch, `tirion-${tirionMode}.log`)
  const env = { SONAR_PROJECT_KEY: 'team_testy', SONAR_HOST_URL: sonar.url }
  const deps = {
    ...defaultDeps({}),
    tirionSettings: tirionSettings({ TESTY_TIRION_BIN: FAKE_TIRION, TIRION_HOME: join(scratch, 'home'), TESTY_TIRION_PASS_ENV: 'FAKE_TIRION_MODE,FAKE_TIRION_LOG', FAKE_TIRION_MODE: tirionMode, FAKE_TIRION_LOG: tirionLog }),
    github: world.github,
    readGate: async () => ({ status: 'passed', reason: 'The quality gate of main passes.' }),
    readPullRequestGate: options => readPullRequestGate({ env, ...options })
  }
  const state = await runShift({
    id: 'flow', repoRoot: world.repoRoot, runsDir, durationMs: 3_600_000, intervalMs: 0, repetitions: 3, maxPatrols: 2,
    publish: true, sonarWaitMs: 400, sonarPollMs: 50, deps
  })
  const dir = join(runsDir, 'flow')
  const json = file => JSON.parse(readFileSync(join(dir, file), 'utf8'))
  const text = file => readFileSync(join(dir, file), 'utf8')
  return { world, sonar, state, json, text, cleanup: async () => { await sonar.close(); world.cleanup() } }
}

test('SonarQube failing the pull request gives Tirion a new attempt, and the verified result updates the same branch', async () => {
  const flow = await runTwoRounds('ok')
  try {
    const { world, json, text } = flow
    assert.equal(flow.state.status, 'finished')
    assert.equal(world.pullRequests().length, 2, 'one draft pull request per repaired test')
    assert.ok(world.pullRequests().every(pull => pull.isDraft && pull.base === 'main'))
    const branches = world.remoteBranches().filter(name => name !== 'main')
    assert.equal(branches.length, 2)
    for (const branch of branches) assert.equal(world.commitsAhead(branch), 2, `${branch}: the follow-up is a second commit on the same branch`)
    assert.equal(world.ghCalls().filter(call => call[1] === 'create').length, 2, 'no duplicate pull request in the second round')
    assert.equal(JSON.stringify(world.ghCalls()).includes('merge'), false)
    assert.equal(world.remoteGit('rev-parse', 'main'), world.git('rev-parse', 'main'), 'main was never pushed to')

    assert.equal(json('patrols/p001/gatekeeper.json').pullRequests['shared-claim'].status, 'failed')
    assert.equal(json('patrols/p001/gatekeeper.json').patches['shared-claim'].disposition, 'held', 'the gate of main passes, but the repair itself failed')
    assert.equal(json('patrols/p002/gatekeeper.json').pullRequests['shared-claim'].status, 'passed')
    assert.equal(json('patrols/p002/gatekeeper.json').patches['shared-claim'].disposition, 'ready-for-review')

    const followUp = json('tirion/c0003-shared-claim.started.json')
    assert.equal(followUp.basePatchId, 'c0001-shared-claim')
    assert.match(followUp.previous, /SonarQube failed the pull request/)
    assert.match(followUp.previous, /javascript:S1481 \(MAJOR\) sample\/x\.spec\.mjs line 5: Remove this unused variable\./)
    assert.equal(json('patches/c0003-shared-claim.status.json').status, 'verified')
    const sharedBranch = branches.find(name => name.startsWith('testy/shared-claim-'))
    assert.ok(world.remoteGit('show', `${sharedBranch}:sample/shared-claim.spec.mjs`).includes('addressed the SonarQube findings'))
    const log = text('night-shift.log')
    assert.ok(log.indexOf('c0003-shared-claim: verified') < log.lastIndexOf('Pushed testy/'), 'verified again before the branch was updated')

    const report = text('morning-report.md')
    for (const phrase of ['Publishing: **on**', 'draft pull request #1', 'SonarQube result for the pushed commit: **passed**', 'placed there on purpose', 'Nothing was merged']) assert.ok(report.includes(phrase), phrase)
    assert.ok(!report.includes('Nothing was merged, pushed or published'))
  } finally {
    await flow.cleanup()
  }
})

test('a follow-up patch the Verifier turns down never reaches the branch', async () => {
  const flow = await runTwoRounds('followup-skip')
  try {
    const { world, json } = flow
    assert.equal(json('patches/c0003-shared-claim.status.json').status, 'rejected')
    for (const branch of world.remoteBranches().filter(name => name !== 'main')) assert.equal(world.commitsAhead(branch), 1, `${branch} was not updated`)
    assert.equal(world.pullRequests().length, 2)
    assert.equal(json('patrols/p002/gatekeeper.json').patches['shared-claim'].disposition, 'not-ready', 'the newest patch was turned down')
    assert.equal(json('patrols/p002/gatekeeper.json').pullRequests['shared-claim'].status, 'failed', 'the pushed commit is still the failing one')
  } finally {
    await flow.cleanup()
  }
})
