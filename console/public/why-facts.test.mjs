import test from 'node:test'
import assert from 'node:assert/strict'
import { starLineWanted } from './star-line.js'
import { whyFactsOf } from './why-facts.js'

test('there is no strip while there is no shift', () => {
  assert.equal(whyFactsOf(null), null)
  assert.equal(whyFactsOf(undefined), null)
})

test('the three facts come from the newest shift, and a missing number says so', () => {
  const facts = whyFactsOf({ testRuns: 1918, roundsFinished: 22, workingMs: 23_400_000, repaired: 2 })
  assert.deepEqual(facts.map(fact => [fact.label, fact.value]), [['Tests repeated', '1,918'], ['Worked alone', '6 h 30 min'], ['Repaired and proved', '2']])
  assert.equal(facts[0].note, 'in 22 rounds of this shift')
  const missing = whyFactsOf({ roundsFinished: 1, workingMs: null })
  assert.deepEqual(missing.map(fact => fact.value), ['not recorded', 'not recorded', 'not recorded'])
  assert.equal(missing[0].note, 'in 1 round of this shift')
})

test('the star line comes only with a finished result, never before one exists', () => {
  assert.equal(starLineWanted({ finished: true, hasResult: true }), true)
  assert.equal(starLineWanted({ finished: true, hasResult: false }), false)
  assert.equal(starLineWanted({ finished: false, hasResult: true }), false)
  assert.equal(starLineWanted({}), false)
})
