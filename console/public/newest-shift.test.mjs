import test from 'node:test'
import assert from 'node:assert/strict'
import { newestShiftLink } from './newest-shift.js'

const shift = (id, status, createdAt) => ({ id, status, createdAt })

test('there is no link while there is no shift', () => {
  assert.equal(newestShiftLink([]), null)
  assert.equal(newestShiftLink(undefined), null)
})

test('a running shift opens its live screen', () => {
  assert.deepEqual(newestShiftLink([shift('shift-b', 'running', '2026-12-23T10:00:00Z')]), { href: '#/shift/shift-b', label: 'See the live shift' })
})

test('every other shift opens its report', () => {
  for (const status of ['finished', 'stopped', 'interrupted', 'error']) {
    assert.deepEqual(newestShiftLink([shift('shift-a', status, '2026-12-23T10:00:00Z')]), { href: '#/shift/shift-a/report', label: 'Read the latest report' }, status)
  }
})

test('the newest shift is the one used, whatever the order of the list', () => {
  const shifts = [shift('old', 'finished', '2026-12-22T10:00:00Z'), shift('new', 'finished', '2026-12-23T10:00:00Z'), shift('mid', 'running', '2026-12-22T20:00:00Z')]
  assert.equal(newestShiftLink(shifts).href, '#/shift/new/report')
})

test('an id that could change the address is never linked', () => {
  assert.equal(newestShiftLink([shift('../../etc', 'finished', '2026-12-23T10:00:00Z')]), null)
  assert.equal(newestShiftLink([shift('a/b', 'finished', '2026-12-23T10:00:00Z')]), null)
})

test('a shift with no date does not break the choice', () => {
  assert.equal(newestShiftLink([shift('a', 'finished'), shift('b', 'finished', '2026-12-23T10:00:00Z')]).href, '#/shift/b/report')
})
