import test from 'node:test'
import assert from 'node:assert/strict'
import { MAX_PROOF_RUNS, failingSeeds, proofSeeds } from './proof-seeds.mjs'
import { parseOptions } from './options.mjs'

test('failing seeds are every seed on which any attempt failed, once each', () => {
  const rows = [{ seed: 5, status: 'failed' }, { seed: 3, status: 'passed' }, { seed: 5, status: 'timedOut' }, { seed: 2, status: 'failed' }]
  assert.deepEqual(failingSeeds(rows), [2, 5])
  assert.deepEqual(failingSeeds([]), [])
})

test('proof seeds: failing seeds first, then the other investigated seeds, then new seeds', () => {
  const seeds = proofSeeds({ failed: [2, 5], investigated: [1, 2, 3, 4, 5, 6], total: 8, patrol: 1 })
  assert.deepEqual(seeds.slice(0, 6), [2, 5, 1, 3, 4, 6])
  assert.equal(seeds.length, 8)
  assert.equal(new Set(seeds).size, 8)
  assert.ok(seeds.slice(6).every(seed => seed > 1000), 'the new seeds are not ones any patrol used')
})

test('a short total keeps every failing seed and fills the rest from the other seeds', () => {
  assert.deepEqual(proofSeeds({ failed: [4], investigated: [1, 2, 3, 4], total: 3, patrol: 1 }), [4, 1, 2])
  assert.deepEqual(proofSeeds({ failed: [1, 2, 3], investigated: [1, 2, 3, 4], total: 2, patrol: 1 }), [1, 2, 3], 'a failing seed is never dropped')
})

test('with nothing failing the plan is the investigated seeds then new ones, and rounds never share new seeds', () => {
  const first = proofSeeds({ failed: [], investigated: [1, 2, 3], total: 20, patrol: 1 })
  const second = proofSeeds({ failed: [], investigated: [4, 5, 6], total: 20, patrol: 2 })
  assert.equal(first.length, 20)
  assert.deepEqual(first.slice(0, 3), [1, 2, 3])
  assert.deepEqual(first.slice(3).filter(seed => second.includes(seed)), [])
})

test('--proof-runs is read strictly and defaults to nothing here (the shift supplies 20)', () => {
  assert.equal(parseOptions(['--proof-runs', '12']).proofRuns, 12)
  assert.equal(parseOptions([]).proofRuns, undefined)
  for (const bad of ['0', '-1', '2.5', 'many', String(MAX_PROOF_RUNS + 1)]) assert.throws(() => parseOptions(['--proof-runs', bad]), /--proof-runs/, bad)
})
