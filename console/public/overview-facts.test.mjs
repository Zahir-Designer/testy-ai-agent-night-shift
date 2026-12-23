import test from 'node:test'
import assert from 'node:assert/strict'
import { factsOf } from './overview-facts.js'

const latest = { roundsFinished: 17, intervalMs: 900_000, repaired: 2, tirion: { calls: 2, limit: 6, costUsd: 0.14, inputTokens: 233_995 } }

test('the facts come from the newest shift', () => {
  assert.deepEqual(factsOf(latest), [
    { label: 'Rounds finished', value: '17', note: 'a new round every 15 min' },
    { label: 'Tirion calls', value: '2 of 6', note: '2 repaired' },
    { label: 'Tirion cost', value: '$0.14', note: '233,995 input tokens' }
  ])
})

test('a total that was not recorded is shown as not recorded, never as a guess', () => {
  const facts = factsOf({ ...latest, tirion: { calls: 2, limit: 6, costUsd: null, inputTokens: null } })
  assert.equal(facts[2].value, 'not recorded')
  assert.equal(facts[2].note, 'Input tokens not recorded')
  assert.equal(facts[1].value, '2 of 6')
})

test('with no shift every fact says so', () => {
  const facts = factsOf(null)
  assert.deepEqual(facts.map(fact => fact.value), ['not recorded', 'not recorded', 'not recorded'])
  assert.ok(facts.every(fact => fact.note === 'No shift has run yet'))
})

test('a round count of zero is a real number, not a missing one', () => {
  assert.equal(factsOf({ ...latest, roundsFinished: 0 })[0].value, '0')
})
