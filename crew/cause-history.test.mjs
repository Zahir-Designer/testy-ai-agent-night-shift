import test from 'node:test'
import assert from 'node:assert/strict'
import { causeChange, describeCauseChange } from './cause-history.mjs'
import { plainWords } from './plain-words.mjs'

test('a different cause in a later round is a change, and the same cause is not', () => {
  const change = causeChange({ round: 1, cause: 'early-check' }, { round: 2, cause: 'shared-data' })
  assert.deepEqual(change, { fromRound: 1, from: 'early-check', to: 'shared-data' })
  assert.equal(describeCauseChange(change, 2), 'Round 2 reached a different cause than round 1: it changed from early-check to shared-data.')
  assert.equal(causeChange({ round: 1, cause: 'app-bug' }, { round: 2, cause: 'app-bug' }), null)
})

test('there is no change without an earlier conclusion', () => {
  assert.equal(causeChange(null, { round: 1, cause: 'app-bug' }), null)
  assert.equal(causeChange({ round: 1 }, { round: 2, cause: 'app-bug' }), null)
})

test('every cause has a plain sentence, and shared data names both tests', () => {
  for (const cause of ['shared-data', 'early-check', 'app-bug', 'inconclusive']) assert.match(plainWords({ cause }), /^[A-Z"].*\.$/, cause)
  const sentence = plainWords({ cause: 'shared-data', sharedRecord: { changedBy: 'approve it', suffered: 'reject it' } })
  assert.ok(sentence.includes('"reject it"') && sentence.includes('"approve it"'))
  assert.match(plainWords({ cause: 'something-new' }), /no plain description/)
})
