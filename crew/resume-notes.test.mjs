import test from 'node:test'
import assert from 'node:assert/strict'
import { createResumeNotes } from './resume-notes.mjs'

function resumed() {
  const lines = []
  return { lines, notes: createResumeNotes((role, message) => lines.push(`${role}: ${message}`), { active: true }) }
}

test('the first resume line states no step count, because steps are still being reused after it', () => {
  const { lines, notes } = resumed()
  notes.reusedRoles('p001', ['investigator', 'fixer'])
  notes.started('p001/verifier/proof-1')
  for (const key of ['a', 'b', 'c', 'd', 'e', 'f']) notes.reused(`p001/verifier/${key}`)
  assert.equal(lines.length, 1)
  assert.match(lines[0], /reused 2 finished roles \(p001\/investigator, p001\/fixer\); continuing with step p001\/verifier\/proof-1$/)
  assert.doesNotMatch(lines[0], /finished steps?/)
})

test('the closing summary counts every step that was reused, and the saved note agrees with it', () => {
  const { lines, notes } = resumed()
  notes.reusedRoles('p001', ['investigator'])
  notes.started('p001/fixer/x')
  for (const key of ['a', 'b', 'c']) notes.reused(key)
  const saved = notes.finish()
  assert.equal(lines.length, 2)
  assert.match(lines.at(-1), /reused 1 finished role \(p001\/investigator\) and 3 finished steps \(a, b, c\); continued at step p001\/fixer\/x$/)
  assert.deepEqual(saved, { reusedRoles: ['p001/investigator'], reusedSteps: 3, continuedAt: 'p001/fixer/x' })
})

test('a resume that finds nothing left to run reports its true counts once, at the end', () => {
  const { lines, notes } = resumed()
  notes.reused('a')
  notes.reused('b')
  notes.finish()
  assert.deepEqual(lines, ['Shift: Resumed: reused 0 finished roles and 2 finished steps (a, b); there was no step left to continue'])
})

test('a shift that is not being resumed writes no resume lines', () => {
  const lines = []
  const notes = createResumeNotes(message => lines.push(message), { active: false })
  notes.started('x')
  assert.equal(notes.finish(), null)
  assert.deepEqual(lines, [])
})
