import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { latestReportLink } from './latest-report.js'

const shift = (id, status, createdAt) => ({ id, status, createdAt })

test('there is no link while there is no shift', () => {
  assert.equal(latestReportLink([]), null)
  assert.equal(latestReportLink(undefined), null)
})

test('a running shift opens its live screen', () => {
  assert.deepEqual(latestReportLink([shift('shift-b', 'running', '2026-12-23T10:00:00Z')]), { href: '#/shift/shift-b' })
})

test('every other shift opens its report', () => {
  for (const status of ['finished', 'stopped', 'interrupted', 'error']) {
    assert.deepEqual(latestReportLink([shift('shift-a', status, '2026-12-23T10:00:00Z')]), { href: '#/shift/shift-a/report' }, status)
  }
})

test('the newest shift is the one used, whatever the order of the list', () => {
  const shifts = [shift('old', 'finished', '2026-12-22T10:00:00Z'), shift('new', 'finished', '2026-12-23T10:00:00Z'), shift('mid', 'running', '2026-12-22T20:00:00Z')]
  assert.deepEqual(latestReportLink(shifts), { href: '#/shift/new/report' })
})

test('an id that could change the address is never linked', () => {
  assert.equal(latestReportLink([shift('../../etc', 'finished', '2026-12-23T10:00:00Z')]), null)
})

test('the page has the link in its top navigation, hidden until a shift exists', async () => {
  const page = await readFile(new URL('./index.html', import.meta.url), 'utf8')
  const nav = page.match(/<nav aria-label="Main">([\s\S]*?)<\/nav>/)[1]
  assert.match(nav, /<a [^>]*id="latest-report"[^>]*\bhidden\b[^>]*>Latest report<\/a>/)
})
