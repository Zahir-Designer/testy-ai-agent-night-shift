import test from 'node:test'
import assert from 'node:assert/strict'
import { morningGreeting } from './morning-greeting.mjs'

const clean = { status: 'finished', roundsFinished: 3, appBugs: 0, interruptions: [], failures: 0 }

test('a clean shift gets a plain good-news line', () => {
  assert.equal(morningGreeting(clean), 'A clean shift: it finished and nothing went wrong.')
})

test('a cut-off shift that carried on says so, and one still waiting says what to do', () => {
  const resumed = { ...clean, interruptions: [{ resumedAt: '2026-12-23T03:00:00Z' }] }
  assert.equal(morningGreeting(resumed), 'The shift was cut off, but it carried on from its saved steps and finished.')
  assert.equal(morningGreeting({ ...clean, status: 'interrupted', interruptions: [{ resumedAt: null }] }), 'The shift was cut off and is not finished. Resume it and it carries on from its last saved step.')
  assert.equal(morningGreeting({ ...clean, interruptions: [{ resumedAt: null }] }), 'The shift was cut off and is not finished. Resume it and it carries on from its last saved step.')
})

test('a stopped shift, one that is still running and one that ended with an error are each named', () => {
  assert.equal(morningGreeting({ ...clean, status: 'stopped' }), 'The shift was stopped before it finished. Resume it and it carries on from its last saved step.')
  assert.equal(morningGreeting({ ...clean, status: 'running' }), 'The shift is still running, so this is a first look.')
  assert.equal(morningGreeting({ ...clean, status: 'error' }), 'The shift stopped with an error. What happened is listed below.')
})

test('a real app bug is said first among the results, in the singular and the plural', () => {
  assert.equal(morningGreeting({ ...clean, appBugs: 1 }), 'TESTY found a real bug in your app. It needs a person, and it is listed first below.')
  assert.equal(morningGreeting({ ...clean, appBugs: 2 }), 'TESTY found real bugs in your app. They need a person, and they are listed first below.')
})

test('things that went wrong are admitted, and an app bug does not hide them', () => {
  assert.equal(morningGreeting({ ...clean, failures: 2 }), 'Part of the shift went wrong. What happened is listed below.')
  assert.equal(morningGreeting({ ...clean, failures: 2, appBugs: 1 }), 'TESTY found a real bug in your app. It needs a person, and it is listed first below.')
})

test('a shift with no finished round has nothing to praise or blame', () => {
  assert.equal(morningGreeting({ ...clean, roundsFinished: 0, status: 'finished' }), 'No round has finished yet, so there is nothing to read yet.')
  assert.equal(morningGreeting({ ...clean, roundsFinished: 0, status: 'running' }), 'The shift is still running, so this is a first look.')
})

test('the same facts always give the same line, and it is one short sentence or two', () => {
  const cases = [clean, { ...clean, appBugs: 1 }, { ...clean, failures: 1 }, { ...clean, status: 'stopped' }, { ...clean, roundsFinished: 0 }]
  for (const facts of cases) {
    const line = morningGreeting(facts)
    assert.equal(line, morningGreeting({ ...facts }))
    assert.ok(line.length < 120 && !line.includes('\n'), line)
    assert.match(line, /^[A-Z]/)
  }
})
