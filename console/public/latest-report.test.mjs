import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { keepLatestReportCurrent, latestReportLink } from './latest-report.js'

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

test('a failed refresh leaves the link as it was and the next one tries again', async () => {
  const timers = []
  const saved = { window: globalThis.window, fetch: globalThis.fetch, setInterval: globalThis.setInterval, error: console.error }
  const answers = [() => Promise.reject(new Error('down')), () => ({ ok: true, json: async () => ({ shifts: [{ id: 'a' }, { id: 'b' }] }) }), () => ({ ok: true, json: async () => ({ shifts: [shift('s1', 'finished', '2026-12-23T10:00:00Z')] }) })]
  const link = { hidden: true, href: null, setAttribute(name, value) { this[name] = value } }
  const logged = []
  globalThis.window = { addEventListener() {} }
  globalThis.setInterval = callback => { timers.push(callback) }
  globalThis.fetch = () => answers.shift()()
  console.error = (...args) => logged.push(args)
  const settle = () => new Promise(done => setImmediate(done))
  try {
    keepLatestReportCurrent(link)
    await settle()
    assert.deepEqual([link.hidden, link.href], [true, null], 'unreachable console')
    timers[0]()
    await settle()
    assert.deepEqual([link.hidden, link.href], [true, null], 'an answer that cannot be read')
    timers[0]()
    await settle()
    assert.deepEqual([link.hidden, link.href], [false, '#/shift/s1/report'], 'tried again and worked')
  } finally {
    Object.assign(globalThis, { window: saved.window, fetch: saved.fetch, setInterval: saved.setInterval })
    console.error = saved.error
  }
})

test('the page has the link in its top navigation, hidden until a shift exists', async () => {
  const page = await readFile(new URL('./index.html', import.meta.url), 'utf8')
  const nav = page.match(/<nav aria-label="Main">([\s\S]*?)<\/nav>/)[1]
  assert.match(nav, /<a [^>]*id="latest-report"[^>]*\bhidden\b[^>]*>Latest report<\/a>/)
})
