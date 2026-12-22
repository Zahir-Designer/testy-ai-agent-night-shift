import test from 'node:test'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { idle, startConsole, waitFor } from './test-support/harness.mjs'

const GOOD = `import { test, expect } from './site-test.mjs'

test('yearly plan shows a price', async ({ page }) => {
  await page.goto('https://example.com/pricing')
  await expect(page.getByText('per year')).toBeVisible()
})
`
const REQUEST = { url: 'https://example.com/pricing', goal: 'Open pricing and choose yearly.', expected: 'A yearly price appears.', confirmed: true }

function fakes({ source = GOOD, results = [] } = {}) {
  const seen = { tasks: [], specs: [] }
  return {
    seen,
    deps: {
      tirionSettings: { bin: '/fake/tirion', env: {} },
      gapMs: 1,
      runTirion: async ({ task, cwd }) => {
        seen.tasks.push(task)
        await writeFile(join(cwd, 'site.spec.mjs'), source)
        return { status: 'succeeded' }
      },
      runSpec: async options => {
        seen.specs.push(options)
        return results[seen.specs.length - 1] ?? { status: 'passed', tests: [{ test: 'yearly plan shows a price', status: 'passed' }] }
      }
    }
  }
}

const jobStatus = (site, id) => async () => {
  const job = (await site.call('GET', `/api/jobs/${id}`)).json()
  return ['review', 'done', 'error'].includes(job.status) ? job : null
}

test('Tirion writes the test, the person reads it, and nothing runs until a second click', async () => {
  const { deps, seen } = fakes()
  const site = await startConsole({ deps })
  try {
    const { id } = (await site.call('POST', '/api/website-tests', REQUEST)).json()
    const job = await waitFor(jobStatus(site, id), 'the test to be written')
    assert.equal(job.status, 'review')
    assert.equal(job.test, GOOD)
    assert.equal(seen.specs.length, 0, 'the test must not run before the second click')
    assert.ok(seen.tasks[0].includes('https://example.com/pricing'))
    await idle(site)
    assert.equal((await site.call('POST', `/api/website-tests/${id}/run`, { repetitions: 5 })).status, 400, 'needs its own confirmation')
    assert.equal((await site.call('POST', `/api/website-tests/${id}/run`, { repetitions: 99, confirmed: true })).status, 400)
    assert.equal((await site.call('POST', `/api/website-tests/${id}/run`, { repetitions: 1, confirmed: true })).status, 400)
    assert.equal(seen.specs.length, 0)
  } finally { await site.close() }
})

test('the test is repeated the chosen number of times and reported as flaky with real counts', async () => {
  const pass = { status: 'passed', tests: [{ test: 't', status: 'passed' }] }
  const fail = { status: 'failed', tests: [{ test: 't', status: 'failed', line: 4, error: 'expected visible' }] }
  const { deps, seen } = fakes({ results: [pass, fail, pass, pass, pass] })
  const site = await startConsole({ deps })
  try {
    const { id } = (await site.call('POST', '/api/website-tests', REQUEST)).json()
    await waitFor(jobStatus(site, id), 'the test to be written')
    await idle(site)
    assert.equal((await site.call('POST', `/api/website-tests/${id}/run`, { repetitions: 5, confirmed: true })).status, 200)
    const job = await waitFor(async () => { const found = (await site.call('GET', `/api/jobs/${id}`)).json(); return found.status === 'done' && found }, 'the runs to finish')
    assert.equal(seen.specs.length, 5)
    assert.equal(seen.specs[0].env.TESTY_ALLOWED_ORIGIN, 'https://example.com')
    assert.equal(job.summary.verdict, 'flaky')
    assert.deepEqual(job.summary.tests, [{ test: 't', attempts: 5, passed: 4, failed: 1, passPercent: 80, label: 'frequent' }])
    assert.equal(job.runs.length, 5)
    assert.match(job.summary.sentence, /passed in 4 runs and failed in 1 of 5/)
  } finally { await site.close() }
})

test('a test that opens another site is refused before anything runs', async () => {
  const { deps, seen } = fakes({ source: GOOD.replace('https://example.com/pricing', 'https://evil.example/') })
  const site = await startConsole({ deps })
  try {
    const { id } = (await site.call('POST', '/api/website-tests', REQUEST)).json()
    const job = await waitFor(jobStatus(site, id), 'the test to be checked')
    assert.equal(job.status, 'error')
    assert.match(job.error, /another site/)
    assert.match(job.error, /Nothing was run/)
    assert.equal(seen.specs.length, 0)
  } finally { await site.close() }
})

test('without Tirion the person is told the step to take', async () => {
  const site = await startConsole({ deps: { tirionSettings: null } })
  try {
    const { id } = (await site.call('POST', '/api/website-tests', REQUEST)).json()
    const job = await waitFor(jobStatus(site, id), 'the failure')
    assert.equal(job.status, 'error')
    assert.match(job.error, /Open Setup/)
  } finally { await site.close() }
})

test('an unconfirmed or unsafe request starts no job and does not call Tirion', async () => {
  const { deps, seen } = fakes()
  const site = await startConsole({ deps })
  try {
    const bad = [{ confirmed: false }, { url: 'ftp://example.com' }, { url: 'https://u:p@example.com' }, { goal: 'my password is hunter22' }, { extra: 1 }]
    for (const patch of bad) assert.equal((await site.call('POST', '/api/website-tests', { ...REQUEST, ...patch })).status, 400, JSON.stringify(patch))
    assert.equal(seen.tasks.length, 0)
    assert.deepEqual((await site.call('GET', '/api/overview')).json().jobs, [])
  } finally { await site.close() }
})

test('a job that was running when TESTY stopped is shown as cut off', async () => {
  const site = await startConsole()
  try {
    site.api.ctx.jobs.save({ id: 'web-old', kind: 'website', status: 'running', createdAt: new Date().toISOString(), target: { url: 'https://example.com/', origin: 'https://example.com' }, runs: [] })
    const job = (await site.call('GET', '/api/jobs/web-old')).json()
    assert.equal(job.status, 'interrupted')
    assert.match(job.error, /stopped while this job was running/)
  } finally { await site.close() }
})
