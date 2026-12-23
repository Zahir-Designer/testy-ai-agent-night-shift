import test from 'node:test'
import assert from 'node:assert/strict'
import { spell, startedWords, waitWords, workName } from './countdown.js'

const MINUTE = 60_000
const NOW = Date.parse('2026-12-23T10:00:00Z')
const endsIn = ms => new Date(NOW + ms).toISOString()

test('time is spelled in whole minutes, rounded up, with hours when there are some', () => {
  assert.equal(spell(67 * MINUTE), '1 h 7 min')
  assert.equal(spell(45 * MINUTE), '45 min')
  assert.equal(spell(59_000), '1 min')
  assert.equal(spell(60 * MINUTE + 1), '1 h 1 min')
  assert.equal(spell(2 * 60 * MINUTE), '2 h 0 min')
})

test('an end that is now or already past never shows a negative time', () => {
  assert.equal(spell(0), 'under 1 min')
  assert.equal(spell(-5 * MINUTE), 'under 1 min')
})

test('a shift with a known end says when the next test can start', () => {
  assert.equal(waitWords({ kind: 'shift', endsAt: endsIn(67 * MINUTE), progress: null }, NOW), 'Next test in 1 h 7 min')
})

test('a start button can use its own words before the time', () => {
  assert.equal(waitWords({ endsAt: endsIn(8 * MINUTE) }, NOW, 'Free in'), 'Free in 8 min')
})

test('a test with runs says which run is going, never past the last one', () => {
  const busy = { kind: 'website', endsAt: null, progress: { done: 2, total: 5 } }
  assert.equal(waitWords(busy, NOW), 'Run 3 of 5')
  assert.equal(waitWords({ ...busy, progress: { done: 5, total: 5 } }, NOW), 'Run 5 of 5')
  assert.equal(waitWords({ ...busy, progress: { done: 0, total: 5 } }, NOW), 'Run 1 of 5')
})

test('work without an end or a progress says Busy, and a free TESTY says nothing', () => {
  assert.equal(waitWords({ kind: 'shift', endsAt: null, progress: null }, NOW), 'Busy')
  assert.equal(waitWords({ kind: 'shift' }, NOW), 'Busy')
  assert.equal(waitWords({ endsAt: 'not a date', progress: { done: 'x', total: 3 } }, NOW), 'Busy')
  assert.equal(waitWords(null, NOW), null)
})

test('what is running is named by its title, else by its kind', () => {
  assert.equal(workName({ title: 'Sample app, long shift', kind: 'shift' }), 'Sample app, long shift')
  assert.equal(workName({ kind: 'website' }), 'Website test')
  assert.equal(workName({ kind: 'project' }), 'Project test')
  assert.equal(workName({ kind: 'shift' }), 'Shift')
  assert.equal(workName({ kind: 'other' }), 'Work in progress')
})

test('a start that was not recorded says so', () => {
  assert.equal(startedWords(null), 'not recorded')
  assert.equal(startedWords('nonsense'), 'not recorded')
  assert.notEqual(startedWords('2026-12-23T12:00:00Z'), 'not recorded')
})
