import test from 'node:test'
import assert from 'node:assert/strict'
import { REPORT_CONTENT_POLICY } from './report-page.mjs'
import { savedShift } from './shift-fixture.mjs'
import { startConsole } from './test-support/harness.mjs'

const report = (site, id, query = '') => site.call('GET', `/api/shifts/${id}/report.html${query}`)

test('the designed report comes as a page with its own content policy, and the console keeps its own', async () => {
  const site = await startConsole()
  try {
    savedShift(site.runsDir, 'night', { status: 'finished' })
    const page = await report(site, 'night')
    assert.equal(page.status, 200)
    assert.equal(page.headers['content-type'], 'text/html; charset=utf-8')
    assert.equal(page.headers['content-security-policy'], REPORT_CONTENT_POLICY)
    assert.equal(page.headers['cache-control'], 'no-store')
    assert.match(page.text, /^<!doctype html>/i)
    assert.doesNotMatch(page.text, /<script/i)
    const json = await site.call('GET', '/api/shifts/night')
    assert.match(json.headers['content-security-policy'], /default-src 'self'/)
  } finally { await site.close() }
})

test('the person\'s answers are added only when the address asks for them', async () => {
  const site = await startConsole()
  try {
    savedShift(site.runsDir, 'night', { status: 'finished' })
    await site.call('POST', '/api/shifts/night/answers', { problem: 'shared-claim', answer: 'false-alarm' })
    assert.doesNotMatch((await report(site, 'night')).text, /Reviewer says/)
    assert.doesNotMatch((await report(site, 'night', '?answers=0')).text, /Reviewer says/)
    assert.equal((await report(site, 'night', '?answers=1')).status, 200)
  } finally { await site.close() }
})

test('an unknown or unsafe shift id is a 404, like every other shift route', async () => {
  const site = await startConsole()
  try {
    for (const id of ['nothing', '..%2f..', '%2e%2e']) assert.equal((await report(site, id)).status, 404, id)
    assert.equal((await site.call('GET', '/api/shifts/%ZZ/report.html')).status, 400)
    assert.equal((await site.call('POST', '/api/shifts/night/report.html', {})).status, 404)
  } finally { await site.close() }
})
