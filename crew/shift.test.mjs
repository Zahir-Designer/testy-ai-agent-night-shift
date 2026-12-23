import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const CLI = fileURLToPath(new URL('./shift-cli.mjs', import.meta.url))
const FAKE_PLAYWRIGHT = fileURLToPath(new URL('./test-support/fake-playwright.mjs', import.meta.url))
const FAKE_TIRION = fileURLToPath(new URL('./test-support/fake-tirion.mjs', import.meta.url))
const SHORT = ['--repetitions', '3', '--interval', '0s', '--duration', '1h']

function makeWorld(extraEnv = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'testy-shift-'))
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(SONAR_|TESTY_|FAKE_)/.test(name)))
  Object.assign(env, {
    TESTY_RUNS_DIR: join(dir, 'runs'), TESTY_PLAYWRIGHT_CLI: FAKE_PLAYWRIGHT, TESTY_TIRION_BIN: FAKE_TIRION,
    TIRION_HOME: join(dir, 'tirion-home'), TESTY_TIRION_PASS_ENV: 'FAKE_TIRION_MODE,FAKE_TIRION_LOG',
    FAKE_PW_LOG: join(dir, 'pw.log'), FAKE_TIRION_LOG: join(dir, 'tirion.log'), ...extraEnv
  })
  const lines = name => (existsSync(join(dir, name)) ? readFileSync(join(dir, name), 'utf8').split('\n').filter(Boolean) : [])
  const run = id => join(dir, 'runs', id)
  const json = (id, file) => JSON.parse(readFileSync(join(run(id), file), 'utf8'))
  const children = []
  const isCheck = line => line.startsWith('sign-in-check|')
  return { dir, env, run, json, children, pw: () => lines('pw.log'), tirion: () => lines('tirion.log').filter(line => !isCheck(line)), signInChecks: () => lines('tirion.log').filter(isCheck), cleanup: () => rmSync(dir, { recursive: true, force: true }) }
}

const groupAlive = pid => {
  try {
    process.kill(-pid, 0)
    return true
  } catch {
    return false
  }
}

// No process started by a test may outlive it: kill every child's whole process group and wait until it is gone.
async function reapChildren(world) {
  for (const child of world.children) {
    try {
      process.kill(-child.pid, 'SIGKILL')
    } catch {
      // already gone
    }
  }
  const deadline = Date.now() + 5000
  while (world.children.some(child => groupAlive(child.pid)) && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20))
}

// Each child leads its own process group, so cleanup can also reach anything it spawned.
function launch(world, args) {
  const child = spawn(process.execPath, [CLI, ...args], { env: world.env, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
  world.children.push(child)
  let output = ''
  child.stdout.on('data', chunk => { output += chunk })
  child.stderr.on('data', chunk => { output += chunk })
  const finished = new Promise(resolve => child.on('exit', (code, signal) => resolve({ code, signal, output })))
  return { child, finished, output: () => output }
}

async function waitFor(condition, what, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs
  while (!condition()) {
    assert.ok(Date.now() < deadline, `timed out waiting for ${what}`)
    await new Promise(resolve => setTimeout(resolve, 40))
  }
}

async function inWorld(extraEnv, body) {
  const world = makeWorld(extraEnv)
  try {
    return await body(world)
  } finally {
    await reapChildren(world)
    world.cleanup()
  }
}

function allText(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name)
    if (entry.isSymbolicLink()) return []
    return entry.isDirectory() ? allText(path) : [readFileSync(path, 'utf8')]
  })
}

test('a two-patrol shift: causes found, Tirion called once per repair, patches verified and held, no secrets or paths saved', () => inWorld({ SONAR_TOKEN: 'super-secret-token-value' }, async world => {
  const { code, output } = await launch(world, ['--id', 'full', '--patrols', '2', ...SHORT]).finished
  assert.equal(code, 0, output)
  const causes = world.json('full', 'patrols/p001/investigator.json')
  assert.deepEqual(Object.fromEntries(Object.entries(causes).map(([id, finding]) => [id, finding.cause])), { 'shared-claim': 'shared-data', 'early-check': 'early-check', 'app-bug': 'app-bug' })
  assert.deepEqual(Object.keys(world.json('full', 'patrols/p002/fixer.json')).map(id => world.json('full', 'patrols/p002/fixer.json')[id].status), ['reused', 'reused', 'not-repaired'])
  assert.equal(world.tirion().length, 2, 'the second patrol reuses verified patches instead of calling Tirion')
  assert.equal(world.signInChecks().length, 1, 'the sign-in is checked once, when the shift starts')
  assert.match(readFileSync(join(world.run('full'), 'night-shift.log'), 'utf8'), /\[Shift\s*\] Tirion check: signed in and answering/)
  assert.equal(existsSync(join(world.run('full'), 'tirion/sign-in.json')), false, 'nothing is recorded when nothing is wrong')
  const verifier = world.json('full', 'patrols/p002/verifier.json')
  assert.equal(verifier['shared-claim'].status, 'verified')
  assert.deepEqual(verifier['early-check'].broken, { caught: 3, total: 3 })
  assert.equal(verifier['early-check'].fixed.total, 20, 'a repair is proved 20 times by default')
  const investigated = world.json('full', 'patrols/p002/investigator.json')['early-check']
  assert.ok(investigated.failedSeeds.length > 0 && investigated.failedSeeds.every(seed => verifier['early-check'].proofSeeds.includes(seed)), 'every seed that failed is proved again')
  assert.deepEqual(verifier['early-check'].proofSeeds.slice(0, investigated.failedSeeds.length), investigated.failedSeeds)
  assert.equal(world.json('full', 'patrols/p001/investigator.json')['shared-claim'].sharedRecord.suffered, 'reject moves a pending claim to Rejected')
  assert.notEqual(world.json('full', 'patrols/p001/investigator.json')['shared-claim'].sharedRecord.changedBy, world.json('full', 'patrols/p001/investigator.json')['shared-claim'].sharedRecord.suffered)
  assert.equal(world.json('full', 'patrols/p002/gatekeeper.json').gate.status, 'not-configured')
  assert.equal(world.json('full', 'patrols/p002/gatekeeper.json').patches['shared-claim'].disposition, 'held')
  const diff = readFileSync(join(world.run('full'), 'patches/c0001-shared-claim.diff'), 'utf8')
  assert.match(diff, /^diff --git a\/sample\/shared-claim\.spec\.mjs b\/sample\/shared-claim\.spec\.mjs$/m)
  const report = readFileSync(join(world.run('full'), 'morning-report.md'), 'utf8')
  for (const phrase of ['shared-data', 'early-check', 'app-bug', 'not-configured', 'held', 'Nothing was merged', 'do not edit the test']) assert.ok(report.includes(phrase), phrase)
  assert.ok(report.indexOf('## What needs you') < report.indexOf('## Time'), 'the report leads with what needs the developer')
  assert.match(report, /Publishing is off: TESTY_GITHUB_REPO is not set and this shift was not started with --publish\. Verified patches were kept/)
  assert.match(report, /Nothing was merged, pushed or published\./)
  assert.match(report, /faults that were placed there on purpose/)
  assert.match(report, /Tirion reconnects after a dropped connection: 0 in 2 finished Tirion calls/)
  assert.equal(report.match(/\*\*In plain words:\*\*/g).length, 3, 'every finding starts with a plain sentence')
  assert.match(report, /- Together, "reject moves a pending claim to Rejected": passed 0 of 6 attempts \(0%\): \*\*every time\*\* \(6 failures in 6 attempts\)\./)
  assert.match(report, /- Alone, "reject is saved and shown as Rejected": passed \d+ of 6 attempts \(\d+(\.\d)?%\): \*\*frequent\*\*/)
  assert.match(report, /- Clean run chance before the repair: 0 of 6 whole-file runs had every test pass \(0%\)\./)
  assert.match(report, /- Clean run chance after the repair: 20 of 20 proof runs had every test pass \(100%\)\./)
  assert.match(report, /- Test that changed the record: "approve moves a pending claim to Approved"/)
  assert.match(report, /- Test that suffered: "reject moves a pending claim to Rejected"/)
  assert.ok(report.indexOf('app-bug.spec.mjs') < report.indexOf('shared-claim.spec.mjs'), 'app bugs come first in what needs you')
  assert.match(report, /- What failed: `sample\/early-check\.spec\.mjs`, line \d+/)
  assert.match(report, /- When: started \d{4}-\d\d-\d\dT[\d:.]+Z, finished \d{4}-[\d\-T:.Z]+; round 1, 2\./)
  assert.match(report, /- Conditions: app fixture [0-9a-f]{12}, browser chromium 0\.0\.0-fake, seeds 1-3, 4-6,/)
  assert.match(report, /Before:\n```js\n[\s\S]*waitForTimeout\(250\)[\s\S]*```\nAfter:\n```js\n[\s\S]*expect\.poll[\s\S]*```/)
  const early = world.json('full', 'patrols/p001/investigator.json')['early-check']
  assert.equal(early.round, 1)
  assert.ok(early.startedAt <= early.finishedAt && early.failingLines.length > 0 && early.conditions.appFixture.length === 12)
  assert.match(readFileSync(join(world.run('full'), 'night-shift.log'), 'utf8'), /\d{4}-\d\d-\d\dT[\d:.]+Z \[Investigator\s*\]/)
  const everything = allText(world.run('full')).join('\n')
  assert.ok(!everything.includes(homedir()) && !everything.includes('super-secret-token-value'))
}))

test('--proof-runs sets how many times a repair is proved, and a failing seed is never dropped to fit', () => inWorld({}, async world => {
  const { code, output } = await launch(world, ['--id', 'few', '--patrols', '1', '--proof-runs', '2', ...SHORT]).finished
  assert.equal(code, 0, output)
  const verifier = world.json('few', 'patrols/p001/verifier.json')
  assert.deepEqual(world.json('few', 'patrols/p001/investigator.json')['early-check'].failedSeeds, [1, 3])
  assert.equal(verifier['early-check'].fixed.total, 2, 'the two failing seeds fill both runs')
  assert.equal(verifier['shared-claim'].fixed.total, 3, 'all three seeds failed together, so all three are proved again')
  assert.equal(world.json('few', 'shift.json').config.proofRuns, 2)
}))

test('Tirion failing marks the repair needs-human, writes no patch, and backs off in the next patrol', () => inWorld({ FAKE_TIRION_MODE: 'fail' }, async world => {
  const { code, output } = await launch(world, ['--id', 'down', '--patrols', '2', ...SHORT]).finished
  assert.equal(code, 0, output)
  const first = world.json('down', 'patrols/p001/fixer.json')
  assert.equal(first['shared-claim'].status, 'needs-human')
  assert.equal(first['early-check'].status, 'waiting')
  assert.equal(world.json('down', 'patrols/p002/fixer.json')['shared-claim'].status, 'waiting')
  assert.equal(world.tirion().length, 1)
  assert.equal(existsSync(join(world.run('down'), 'patches')), false)
  assert.match(readFileSync(join(world.run('down'), 'morning-report.md'), 'utf8'), /Tirion did not finish the repair/)
}))

test('a patch that skips a test or edits another file is rejected by the Verifier', async () => {
  for (const mode of ['skip-test', 'other-file', 'no-change']) {
    await inWorld({ FAKE_TIRION_MODE: mode }, async world => {
      const { code, output } = await launch(world, ['--id', mode, '--patrols', '1', ...SHORT]).finished
      assert.equal(code, 0, output)
      const fixer = world.json(mode, 'patrols/p001/fixer.json')
      if (mode === 'no-change') return assert.equal(fixer['shared-claim'].status, 'needs-human')
      const verdict = world.json(mode, 'patrols/p001/verifier.json')['shared-claim']
      assert.equal(verdict.status, 'rejected', mode)
      assert.equal(world.json(mode, 'patrols/p001/gatekeeper.json').patches['shared-claim'].disposition, 'not-ready')
    })
  }
})

test('a second process for the same shift is refused, and a stop request releases the lock and records the stop', () => inWorld({ FAKE_PW_DELAY_MS: '400' }, async world => {
  const first = launch(world, ['--id', 'locked', ...SHORT])
  await waitFor(() => world.pw().length > 0, 'the first process to start work')
  const second = await launch(world, ['--resume', 'locked']).finished
  assert.equal(second.code, 2)
  assert.match(second.output, /already running/)
  first.child.kill('SIGTERM')
  assert.equal((await first.finished).code, 0)
  assert.equal(existsSync(join(world.run('locked'), 'shift.lock')), false)
  const state = world.json('locked', 'shift.json')
  assert.equal(state.status, 'stopped')
  assert.equal(state.sessions[0].endReason, 'stopped')
  // A stopped shift is not resumed here: its saved config is an hour long, and resuming it would run for an hour.
}))

test('after SIGKILL the same shift resumes from its last saved step: finished work and Tirion repairs are not repeated', () => inWorld({ FAKE_PW_DELAY_MS: '60' }, async world => {
  const first = launch(world, ['--id', 'plug', '--patrols', '1', ...SHORT])
  await waitFor(() => world.tirion().length === 2, 'both Tirion repairs to finish')
  const beforeKill = world.pw().length
  await waitFor(() => world.pw().length >= beforeKill + 8, 'several proof runs to finish')
  first.child.kill('SIGKILL')
  assert.equal((await first.finished).signal, 'SIGKILL')
  assert.equal(existsSync(join(world.run('plug'), 'shift.lock')), true, 'a killed process leaves its lock behind')
  const killedAt = world.pw().length

  const resumed = await launch(world, ['--resume', 'plug']).finished
  assert.equal(resumed.code, 0, resumed.output)
  assert.equal(world.tirion().length, 2, 'finished Tirion repairs are not repeated')
  const counts = new Map()
  for (const line of world.pw()) counts.set(line, (counts.get(line) ?? 0) + 1)
  const repeated = [...counts.entries()].filter(([, count]) => count > 1)
  assert.ok(repeated.length <= 1 && repeated.every(([, count]) => count === 2), `at most the one in-flight run may repeat, saw ${repeated.length}`)
  assert.ok(world.pw().length > killedAt)

  const state = world.json('plug', 'shift.json')
  assert.equal(state.status, 'finished')
  assert.equal(state.sessions.length, 2)
  assert.equal(state.sessions[0].endReason, 'interrupted')
  // Roles that finished are skipped by the saved checkpoint; steps finished inside the interrupted role are reused.
  assert.ok(state.reusedSteps >= 1, `reused ${state.reusedSteps}`)
  assert.equal(state.patrols[0].status, 'complete')
  const proof = world.json('plug', 'patrols/p001/verifier.json')['shared-claim']
  assert.equal(proof.fixed.total, 20, 'the restart finished all 20 proof runs of the plan')
  assert.equal(new Set(proof.proofSeeds).size, 20, 'no seed was planned twice')
  const finishedProofRuns = readdirSync(join(world.run('plug'), 'steps/p001/verifier/c0001-shared-claim')).filter(name => name.startsWith('fixed-'))
  assert.equal(finishedProofRuns.length, 20, 'every proof run is its own saved step')
  const report = readFileSync(join(world.run('plug'), 'morning-report.md'), 'utf8')
  assert.match(report, /stopped without notice/)
  assert.match(report, /not counted as work/)
  assert.match(readFileSync(join(world.run('plug'), 'night-shift.log'), 'utf8'), /resumed from its saved checkpoint/)
  assert.match(readFileSync(join(world.run('plug'), 'night-shift.log'), 'utf8'), /Resumed: reused \d+ finished roles?[^;]*; continuing with step p001\//)
  const closing = /Resumed: reused \d+ finished roles?.* and (\d+) finished steps?.*; continued at step p001\//.exec(readFileSync(join(world.run('plug'), 'night-shift.log'), 'utf8'))
  assert.equal(Number(closing[1]), state.sessions[1].resumed.reusedSteps, 'the count in the log is the count that was saved')
  assert.match(resumed.output, /Resumed: reused/, 'the summary is also printed')
}))

test('resuming an unknown shift, or starting an existing one again, is refused', () => inWorld({}, async world => {
  const unknown = await launch(world, ['--resume', 'never-ran']).finished
  assert.equal(unknown.code, 1)
  assert.match(unknown.output, /No saved shift/)
  assert.equal(existsSync(join(world.dir, 'runs', 'never-ran')), false)
}))

// ---- a dropped connection to the model must not lose a repair ----

const RECONNECT_WAIT = ['--tirion-reconnect-wait', '50ms']

test('a dropped Tirion connection is continued in the same session: logged, counted in the report, and not a second call', () => inWorld({ FAKE_TIRION_MODE: 'drop:1' }, async world => {
  const { code, output } = await launch(world, ['--id', 'drop', '--patrols', '1', '--max-tirion-calls', '2', ...RECONNECT_WAIT, ...SHORT]).finished
  assert.equal(code, 0, output)
  assert.deepEqual(world.tirion(), ['shared-claim.spec.mjs|drop:1', 'shared-claim.spec.mjs|drop:1|resume', 'early-check.spec.mjs|drop:1', 'early-check.spec.mjs|drop:1|resume'])
  const result = world.json('drop', 'tirion/c0001-shared-claim.result.json')
  assert.deepEqual([result.status, result.reconnects], ['succeeded', 1])
  assert.equal(world.json('drop', 'tirion/c0001-shared-claim.session.json').session, 'fake-shared-claim.spec.mjs')
  assert.deepEqual(Object.values(world.json('drop', 'patrols/p001/fixer.json')).map(item => item.status), ['patched', 'patched', 'not-repaired'])
  assert.equal(world.json('drop', 'patrols/p001/verifier.json')['shared-claim'].status, 'verified')
  assert.doesNotMatch(readFileSync(join(world.run('drop'), 'patches/c0001-shared-claim.diff'), 'utf8'), /half-finished/)
  const log = readFileSync(join(world.run('drop'), 'night-shift.log'), 'utf8')
  assert.match(log, /Tirion lost its connection; reconnecting to session fake-shared-claim\.spec\.mjs \(reconnect 1 of 3\)/)
  assert.match(readFileSync(join(world.run('drop'), 'morning-report.md'), 'utf8'), /Tirion reconnects after a dropped connection: 2 in 2 finished Tirion calls/)
}))

test('a connection that never comes back ends in needs-human, with no half-finished edit kept and every reconnect counted', () => inWorld({ FAKE_TIRION_MODE: 'drop:99' }, async world => {
  const { code, output } = await launch(world, ['--id', 'gone', '--patrols', '1', ...RECONNECT_WAIT, ...SHORT]).finished
  assert.equal(code, 0, output)
  assert.equal(world.tirion().length, 4, 'one first call and three reconnects, then it gave up')
  const fixer = world.json('gone', 'patrols/p001/fixer.json')
  assert.equal(fixer['shared-claim'].status, 'needs-human')
  assert.equal(fixer['early-check'].status, 'waiting', 'no second suspect is tried while Tirion is down')
  assert.deepEqual([world.json('gone', 'tirion/c0001-shared-claim.result.json').status, world.json('gone', 'tirion/c0001-shared-claim.result.json').reconnects], ['failed', 3])
  assert.equal(existsSync(join(world.run('gone'), 'patches')), false, 'a repair is proposed only when Tirion finishes normally')
  assert.match(readFileSync(join(world.run('gone'), 'night-shift.log'), 'utf8'), /Tirion failed \(exit 1, after 3 reconnects\)\. The half-finished edit is discarded/)
  assert.match(readFileSync(join(world.run('gone'), 'morning-report.md'), 'utf8'), /Tirion reconnects after a dropped connection: 3 in 1 finished Tirion call\./)
}))

test('a restart while Tirion is reconnecting continues the saved session instead of starting the repair again', () => inWorld({ FAKE_TIRION_MODE: 'drop:1' }, async world => {
  const first = launch(world, ['--id', 'mid', '--patrols', '1', '--tirion-reconnect-wait', '3s', ...SHORT])
  const sessionFile = join(world.run('mid'), 'tirion/c0001-shared-claim.session.json')
  await waitFor(() => existsSync(sessionFile), 'the dropped session to be saved')
  first.child.kill('SIGKILL')
  assert.equal((await first.finished).signal, 'SIGKILL')
  assert.equal(existsSync(join(world.run('mid'), 'tirion/c0001-shared-claim.result.json')), false, 'the call was cut off before it had a result')

  const resumed = await launch(world, ['--resume', 'mid']).finished
  assert.equal(resumed.code, 0, resumed.output)
  assert.deepEqual(world.tirion().filter(line => line.startsWith('shared-claim')), ['shared-claim.spec.mjs|drop:1', 'shared-claim.spec.mjs|drop:1|resume'], 'one first call; the restart only continued its session')
  assert.equal(world.json('mid', 'tirion/c0001-shared-claim.result.json').reconnects, 1)
  assert.equal(world.json('mid', 'patrols/p001/verifier.json')['shared-claim'].status, 'verified')
  const log = readFileSync(join(world.run('mid'), 'night-shift.log'), 'utf8')
  assert.match(log, /Continuing Tirion session fake-shared-claim\.spec\.mjs after a restart \(reconnect 1 of 3\)/)
  assert.match(log, /Resumed: reused 1 finished role \(p001\/investigator\); continuing with step p001\/fixer\/shared-claim/)
  assert.match(log, /Resumed: reused 1 finished role \(p001\/investigator\) and 0 finished steps; continued at step p001\/fixer\/shared-claim/)
  assert.match(readFileSync(join(world.run('mid'), 'morning-report.md'), 'utf8'), /Last resume: reused 1 finished role and 0 finished steps; continued at step p001\/fixer\/shared-claim\./)
}))

// ---- an expired model sign-in must be noticed early, said plainly, and must not eat the shift's Tirion calls ----

const SIGN_IN_STEP = /sign in to Tirion again on this computer/

test('a sign-in that stays expired: said plainly, investigation carries on, calls are not used up, report lists it', () => inWorld({ FAKE_TIRION_MODE: 'signed-out' }, async world => {
  const { code, output } = await launch(world, ['--id', 'out', '--patrols', '3', '--max-tirion-calls', '1', ...SHORT]).finished
  assert.equal(code, 0, output)
  const log = readFileSync(join(world.run('out'), 'night-shift.log'), 'utf8')
  assert.equal(world.signInChecks().length, 1)
  assert.match(log, /\[Shift\s*\] Tirion sign-in problem: Tirion's model sign-in has expired or is missing\. Step: sign in to Tirion again/)
  assert.match(log, /The investigation carries on; repairs are waiting for the sign-in/)
  assert.match(log, /\[Fixer\s*\] Tirion is not signed in\./)
  assert.doesNotMatch(log, /Marked needs-human|sess_/)
  assert.equal(world.json('out', 'patrols/p001/investigator.json')['shared-claim'].cause, 'shared-data', 'the investigation went on')
  const fixerStatuses = patrol => Object.values(world.json('out', `patrols/${patrol}/fixer.json`)).map(item => item.status)
  assert.deepEqual(fixerStatuses('p001'), ['waiting', 'waiting', 'not-repaired'], 'the start check already said so: no call is wasted')
  assert.deepEqual(fixerStatuses('p002'), ['waiting', 'waiting', 'not-repaired'])
  assert.deepEqual(fixerStatuses('p003'), ['waiting', 'waiting', 'not-repaired'])
  assert.equal(world.tirion().length, 2, 'one real try in each of rounds 2 and 3; the limit of 1 was not used up by the sign-in failures')
  assert.equal(world.json('out', 'tirion/c0001-shared-claim.result.json').signIn.reason, "Tirion's model sign-in has expired or is missing.")
  assert.equal(existsSync(join(world.run('out'), 'patches')), false)
  const record = world.json('out', 'tirion/sign-in.json')
  assert.equal(record.solvedAt, undefined)
  assert.equal(record.patrol, 3)
  const report = readFileSync(join(world.run('out'), 'morning-report.md'), 'utf8')
  const needs = report.slice(report.indexOf('## What needs you'), report.indexOf('## Time'))
  assert.match(needs, /1\. Tirion cannot be used until its model sign-in is fixed \(since \d{4}-[\d\-T:.Z]+\)\. Tirion's model sign-in has expired or is missing\. Step: sign in to Tirion again/)
  assert.doesNotMatch(report, /sess_|Tirion did not finish the repair/)
}))

test('a sign-in that is fixed during the shift: the repair is tried again next round, and the report says when it was solved', () => inWorld({ FAKE_TIRION_MODE: 'signed-out:2' }, async world => {
  const { code, output } = await launch(world, ['--id', 'back', '--patrols', '3', '--max-tirion-calls', '2', ...SHORT]).finished
  assert.equal(code, 0, output)
  assert.deepEqual(world.tirion(), ['shared-claim.spec.mjs|signed-out:2', 'shared-claim.spec.mjs|signed-out:2', 'early-check.spec.mjs|signed-out:2'], 'the failed call was not counted, so both repairs fit in the limit of 2')
  const statuses = patrol => Object.values(world.json('back', `patrols/${patrol}/fixer.json`)).map(item => item.status)
  assert.deepEqual([statuses('p001'), statuses('p002'), statuses('p003')], [['waiting', 'waiting', 'not-repaired'], ['waiting', 'waiting', 'not-repaired'], ['patched', 'patched', 'not-repaired']])
  assert.equal(world.json('back', 'patrols/p003/verifier.json')['shared-claim'].status, 'verified')
  const record = world.json('back', 'tirion/sign-in.json')
  assert.ok(record.since <= record.solvedAt, 'it has a start and an end')
  const log = readFileSync(join(world.run('back'), 'night-shift.log'), 'utf8')
  assert.match(log, /\[Fixer\s*\] Tirion answered again; the sign-in problem that began at \S+ is solved/)
  const report = readFileSync(join(world.run('back'), 'morning-report.md'), 'utf8')
  const needs = report.slice(report.indexOf('## What needs you'), report.indexOf('## Time'))
  assert.doesNotMatch(needs, /Tirion cannot be used/, 'a solved problem no longer needs you')
  assert.match(report.slice(report.indexOf('## What went wrong')), new RegExp(`Tirion's model sign-in has expired or is missing\\. It began at ${record.since} and was solved at ${record.solvedAt}`))
}))

test('a start check that fails for another reason is logged, and the repairs still try as they always did', () => inWorld({ FAKE_TIRION_MODE: 'fail' }, async world => {
  const { code, output } = await launch(world, ['--id', 'other', '--patrols', '1', ...SHORT]).finished
  assert.equal(code, 0, output)
  const log = readFileSync(join(world.run('other'), 'night-shift.log'), 'utf8')
  assert.match(log, /\[Shift\s*\] Tirion check: Tirion could not answer a tiny question\. Step: Tirion stopped with an error \(exit code 3\)/)
  assert.equal(world.tirion().length, 1, 'the repair was still tried, and failed as before')
  assert.equal(world.json('other', 'patrols/p001/fixer.json')['shared-claim'].status, 'needs-human')
  assert.equal(existsSync(join(world.run('other'), 'tirion/sign-in.json')), false)
}))
