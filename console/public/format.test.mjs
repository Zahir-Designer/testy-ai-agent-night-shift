import test from 'node:test'
import assert from 'node:assert/strict'
import { plainText, reviewLink, sentenceCase } from './format.js'

test('the screen says round, never patrol, and drops the report symbols', () => {
  assert.equal(plainText('Patrol 2 failed: **bad** `code`; patrols 3 and 4, PATROL kept'), 'Round 2 failed: bad code; rounds 3 and 4, PATROL kept')
  assert.equal(plainText('investigator on x, patrol 1: it broke'), 'investigator on x, round 1: it broke')
  assert.equal(plainText('Nothing to change'), 'Nothing to change')
})

test('every sentence starts with a capital letter, and numbers and quotes are left alone', () => {
  assert.equal(sentenceCase('the test is right. fix the app; do not edit it? yes! ok'), 'The test is right. Fix the app; do not edit it? Yes! Ok')
  assert.equal(sentenceCase('2 tests repaired. "quoted" words'), '2 tests repaired. "quoted" words')
  assert.equal(sentenceCase(''), '')
})

test('review of a patch file becomes a link to the code change, and nothing else does', () => {
  assert.deepEqual(reviewLink('review patches/c0001-shared-claim.diff and apply it yourself if you agree.'), { link: 'Review the code change', rest: ' and apply it yourself if you agree.' })
  assert.deepEqual(reviewLink('review patches/c0002-x.diff'), { link: 'Review the code change', rest: '' })
  assert.equal(reviewLink('the patch is verified but held, because the gate failed.'), null)
  assert.equal(reviewLink('review patches/../../etc/passwd and more'), null)
  const started = performance.now()
  assert.equal(reviewLink(`review patches/${'a.'.repeat(50_000)}`), null)
  assert.ok(performance.now() - started < 200)
})
