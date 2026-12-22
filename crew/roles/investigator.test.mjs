import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createLedger, createStore } from '../store.mjs'
import { SUSPECTS } from '../suspects.mjs'
import { patrolKey } from './common.mjs'
import { investigate } from './investigator.mjs'

const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url))
const REPETITIONS = 3
const markers = overrides => ({ leftPending: false, lateSave: false, sharedClaim: null, ...overrides })

// A scripted Playwright: `plan(file, seed, round)` says whether that run fails and what the app log shows.
function scriptedRunner(plan) {
  return async ({ file, test, seed }) => {
    const suspect = SUSPECTS.find(item => item.file === file)
    const round = Math.floor((seed - 1) / REPETITIONS) + 1
    return (test ? [test] : suspect.tests).map(name => {
      const failure = plan(file, seed, round)
      return { test: name, status: failure ? 'failed' : 'passed', error: '', line: 5, browser: 'chromium', startedAt: '2026-12-23T01:00:00.000Z', finishedAt: '2026-12-23T01:00:01.000Z', events: [], claimIds: [], actions: [], markers: markers(failure ?? {}) }
    })
  }
}

async function investigateRounds(rounds, plan) {
  const dir = mkdtempSync(join(tmpdir(), 'testy-investigator-'))
  try {
    const store = createStore(dir)
    const logged = []
    const deps = { runPlaywright: scriptedRunner(plan) }
    const base = { store, ledger: createLedger(store), log: (role, message) => logged.push(message), deps, config: { repetitions: REPETITIONS }, sampleDir: dir, repoRoot: REPO_ROOT }
    const saved = {}
    for (let patrol = 1; patrol <= rounds; patrol++) {
      await investigate({ ...base, patrol })
      saved[patrol] = store.readJson(`patrols/${patrolKey(patrol)}/investigator.json`)
    }
    return { findingOf: (patrol, id) => saved[patrol][id], logged }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

// Early check fails on seed 2 in round 1 only; the app bug appears from round 2 on.
const plan = (file, seed, round) => {
  if (file === 'early-check.spec.mjs' && round === 1 && seed === 2) return { lateSave: true }
  if (file === 'app-bug.spec.mjs' && round >= 2) return { leftPending: true }
  return null
}

test('a finding keeps every seed that failed and the clean runs of the whole file', async () => {
  const { findingOf } = await investigateRounds(1, plan)
  const early = findingOf(1, 'early-check')
  assert.equal(early.cause, 'early-check')
  assert.deepEqual(early.failedSeeds, [2])
  assert.deepEqual(early.cleanRuns.map(run => run.clean), [true, false, true])
  const shared = findingOf(1, 'shared-claim')
  assert.deepEqual(shared.failedSeeds, [])
  assert.equal(shared.cleanRuns.length, REPETITIONS, 'two tests together make one whole-file run per repetition')
  assert.equal(findingOf(1, 'early-check').causeChange, undefined, 'the first round has nothing to change from')
})

test('a later round that reaches a different cause records the change and logs it', async () => {
  const { findingOf, logged } = await investigateRounds(2, plan)
  assert.deepEqual(findingOf(2, 'app-bug').causeChange, { fromRound: 1, from: 'inconclusive', to: 'app-bug' })
  assert.deepEqual(findingOf(2, 'early-check').causeChange, { fromRound: 1, from: 'early-check', to: 'inconclusive' })
  assert.equal(findingOf(2, 'shared-claim').causeChange, undefined, 'the same cause in both rounds is no change')
  assert.ok(logged.some(message => /app-bug: Round 2 reached a different cause than round 1: it changed from inconclusive to app-bug/.test(message)))
})
