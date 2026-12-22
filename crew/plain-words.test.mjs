import test from 'node:test'
import assert from 'node:assert/strict'
import { plainWords } from './plain-words.mjs'

const row = (setup, test, attempts, failed) => ({ setup, test, attempts, passed: attempts - failed, failed })
const SHARED = { claimId: 1, action: 'approve', seenStatus: 'Approved', changedBy: 'approve it', suffered: 'reject it' }
const sharedData = { cause: 'shared-data', sharedRecord: SHARED }

test('shared data that fails in every shared run says it passes alone and fails every time after the other test', () => {
  const sentence = plainWords(sharedData, [row('alone', 'reject it', 18, 0), row('together', 'reject it', 18, 18)])
  assert.match(sentence, /passes alone \(18 of 18 runs\)/)
  assert.match(sentence, /fails every time after "approve it" has run \(18 of 18 runs\)/)
  assert.doesNotMatch(sentence, /sometimes/i)
})

test('shared data that fails in some shared runs says it sometimes fails, with the count', () => {
  const sentence = plainWords(sharedData, [row('alone', 'reject it', 12, 0), row('together', 'reject it', 12, 4)])
  assert.match(sentence, /"reject it" sometimes fails \(4 of 12 runs\) when "approve it" has already changed the same record/)
  assert.doesNotMatch(sentence, /every time/)
})

test('shared data with no counts for the test makes no claim about how often', () => {
  for (const counts of [undefined, [], [row('together', 'someone else', 6, 6)], [row('together', 'reject it', 6, 0)]]) {
    const sentence = plainWords(sharedData, counts)
    assert.doesNotMatch(sentence, /sometimes|every time|\d/i, JSON.stringify(counts))
    assert.ok(sentence.includes('"reject it"') && sentence.includes('"approve it"'))
  }
})

test('shared data does not claim it passes alone when it failed alone', () => {
  const sentence = plainWords(sharedData, [row('alone', 'reject it', 10, 2), row('together', 'reject it', 10, 10)])
  assert.doesNotMatch(sentence, /passes alone/)
  assert.match(sentence, /every time/)
})

test('an early check says sometimes only when it failed in some runs, and gives the count', () => {
  const some = plainWords({ cause: 'early-check' }, [row('alone', 'save', 18, 5)])
  assert.match(some, /sometimes/)
  assert.match(some, /failed in 5 of 18 runs when run alone/)
})

test('an early check that failed every time never says sometimes', () => {
  const every = plainWords({ cause: 'early-check' }, [row('together', 'save', 9, 9), row('alone', 'other', 9, 0)])
  assert.doesNotMatch(every, /sometimes/i)
  assert.match(every, /failed every time \(9 of 9 runs\) when run with the other tests/)
  assert.doesNotMatch(plainWords({ cause: 'early-check' }), /sometimes/i)
})

test('the counts of the finding itself are used when none are given', () => {
  assert.match(plainWords({ cause: 'early-check', counts: [row('alone', 'save', 6, 1)] }), /sometimes.*1 of 6 runs/)
})

test('every sentence is short, starts with a capital and ends with a full stop', () => {
  const sentences = [
    plainWords(sharedData, [row('together', 'reject it', 18, 18)]),
    plainWords(sharedData, [row('together', 'reject it', 18, 3)]),
    plainWords({ cause: 'early-check' }, [row('alone', 'save', 18, 3)]),
    plainWords({ cause: 'app-bug' }),
    plainWords({ cause: 'inconclusive' })
  ]
  for (const text of sentences) {
    assert.match(text, /^[A-Z"].*\.$/)
    for (const part of text.split(/(?<=\.) /)) assert.ok(part.split(' ').length <= 30, part)
  }
})
