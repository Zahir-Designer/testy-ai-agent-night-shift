import test from 'node:test'
import assert from 'node:assert/strict'
import { filterRows, rowsOf } from './history-rows.js'
import { countWords } from './share-text.js'

const NOW = Date.parse('2026-12-23T12:00:00Z')
const daysAgo = days => new Date(NOW - days * 86_400_000).toISOString()

const overview = {
  shifts: [
    { id: 'night-1', status: 'finished', title: 'Sample app, long shift', createdAt: daysAgo(0.2), roundsFinished: 22 },
    { id: 'shift-old', status: 'running', title: 'Sample app, quick try', createdAt: daysAgo(40), roundsFinished: 1 }
  ],
  jobs: [
    { id: 'web-1', kind: 'website', status: 'done', title: 'https://yourshop.com/pricing?coupon=1', createdAt: daysAgo(3), verdict: 'Steady pass', passed: 3, runs: 3 },
    { id: 'project-1', kind: 'project', status: 'done', title: 'price.spec.mjs in /Users/sam/work/my-project', createdAt: daysAgo(10), verdict: 'Flaky', passed: 5, runs: 8 },
    { id: 'web-2', kind: 'website', status: 'review', title: 'https://other.example', createdAt: daysAgo(20), verdict: null, passed: 0, runs: 0 }
  ]
}

test('shifts and tests make one list, newest first, each opening its result', () => {
  const rows = rowsOf(overview)
  assert.deepEqual(rows.map(row => row.id), ['night-1', 'web-1', 'project-1', 'web-2', 'shift-old'])
  assert.equal(rows[0].href, '#/shift/night-1/report')
  assert.equal(rows[4].href, '#/shift/shift-old')
  assert.equal(rows[1].href, '#/job/web-1')
})

test('a row shows the site name or the folder name, a verdict, and honest counts', () => {
  const [, web, project, waiting] = rowsOf(overview)
  assert.equal(web.name, 'yourshop.com')
  assert.equal(project.name, 'price.spec.mjs in my-project')
  assert.deepEqual([web.status, web.kind, web.detail], ['Steady pass', 'good', 'Passed 3 of 3 runs.'])
  assert.deepEqual([project.status, project.kind, project.detail], ['Flaky', 'flaky', 'Passed 5 of 8 runs.'])
  assert.deepEqual([waiting.status, waiting.detail], ['Waiting for you to read the test', 'No run has finished.'])
})

test('type, period and search narrow the list, and the count says how many of all are shown', () => {
  const rows = rowsOf(overview)
  const ids = choice => filterRows(rows, choice, NOW).map(row => row.id)
  assert.equal(ids({}).length, 5)
  assert.deepEqual(ids({ type: 'website' }), ['web-1', 'web-2'])
  assert.deepEqual(ids({ type: 'shift' }), ['night-1', 'shift-old'])
  assert.deepEqual(ids({ period: '7' }), ['night-1', 'web-1'])
  assert.deepEqual(ids({ period: '30' }), ['night-1', 'web-1', 'project-1', 'web-2'])
  assert.deepEqual(ids({ query: ' PRICE ' }), ['project-1'])
  assert.deepEqual(ids({ query: 'night-1' }), ['night-1'])
  assert.deepEqual(ids({ type: 'website', period: '7', query: 'shop' }), ['web-1'])
  assert.deepEqual(ids({ query: 'nothing like this' }), [])
  assert.equal(countWords(ids({ period: '30' }).length, rows.length), '4 of 5 shown')
})

test('a row without a date shows only under All time', () => {
  const rows = rowsOf({ shifts: [], jobs: [{ id: 'web-x', kind: 'website', status: 'done', title: 'a', createdAt: undefined, verdict: 'Flaky', passed: 1, runs: 2 }] })
  assert.equal(filterRows(rows, { period: '7' }, NOW).length, 0)
  assert.equal(filterRows(rows, { period: 'all' }, NOW).length, 1)
  assert.deepEqual(rowsOf(undefined), [])
})
