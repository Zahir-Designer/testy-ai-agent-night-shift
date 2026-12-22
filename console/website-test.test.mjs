import test from 'node:test'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { idle, startConsole, waitFor } from './test-support/harness.mjs'

const GOOD = `import { test, expect } from './site-test.mjs'

test('yearly plan shows a price', async ({ page }) => {
  await page.goto('https://example.com/pricing')
  // Checks: "A yearly price appears."
  await expect(page.getByText('per year')).toBeVisible()
})
`
const NO_COMMENT = GOOD.replace('  // Checks: "A yearly price appears."\n', '')
const INVENTED_QUOTE = GOOD.replace('A yearly price appears.', 'A Buy button appears.')
const REQUEST = { url: 'https://example.com/pricing', goal: 'Open pricing and choose yearly.', expected: 'A yearly price appears.', confirmed: true }

// `source` is one file, or a list of files handed out in turn: the first for Tirion's first try, and so on.
function fakes({ source = GOOD, results = [] } = {}) {
  const seen = { tasks: [], specs: [] }
  const sourceFor = turn => (Array.isArray(source) ? source[Math.min(turn, source.length - 1)] : source)
  return {
    seen,
    deps: {
      tirionSettings: { bin: '/fake/tirion', env: {} },
      gapMs: 1,
      runTirion: async ({ task, cwd }) => {
        seen.tasks.push(task)
        await writeFile(join(cwd, 'site.spec.mjs'), sourceFor(seen.tasks.length - 1))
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

test('the task handed to Tirion holds the address, the goal and the expected result exactly as typed', async () => {
  const { deps, seen } = fakes()
  const site = await startConsole({ deps })
  try {
    const typed = { url: 'https://example.com/claims/7', goal: 'Open the claim, then read the "status" line.', expected: 'The claim\'s status says Pending, and there is an "Approve" button and a "Reject" button' }
    const { id } = (await site.call('POST', '/api/website-tests', { ...REQUEST, ...typed })).json()
    await waitFor(jobStatus(site, id), 'the test to be written')
    for (const [name, value] of Object.entries(typed)) assert.ok(seen.tasks[0].includes(JSON.stringify(value)), `the task must hold the ${name} exactly as typed`)
  } finally { await site.close() }
})

test('the review lists what the test checks, taken from its Checks comments', async () => {
  const { deps } = fakes()
  const site = await startConsole({ deps })
  try {
    const { id } = (await site.call('POST', '/api/website-tests', REQUEST)).json()
    const job = await waitFor(jobStatus(site, id), 'the test to be written')
    assert.deepEqual(job.checks, ['A yearly price appears.'])
    assert.equal(job.expected, REQUEST.expected)
  } finally { await site.close() }
})

test('a test with a missing or invented Checks comment gets one more try that names the problem', async () => {
  for (const [what, first, problem] of [['missing', NO_COMMENT, /no \\"\/\/ Checks:\\" comment right before it/], ['invented', INVENTED_QUOTE, /quotes words that were not written: \\"A Buy button appears\./]]) {
    const { deps, seen } = fakes({ source: [first, GOOD] })
    const site = await startConsole({ deps })
    try {
      const { id } = (await site.call('POST', '/api/website-tests', REQUEST)).json()
      const job = await waitFor(jobStatus(site, id), 'the test to be written')
      assert.equal(job.status, 'review', what)
      assert.equal(seen.tasks.length, 2, what)
      assert.doesNotMatch(seen.tasks[0], /previous file was rejected/, what)
      assert.match(seen.tasks[1], problem, what)
      assert.equal(job.test, GOOD, what)
    } finally { await site.close() }
  }
})

test('a test that is still not clear after the second try is stopped with a clear message', async () => {
  const { deps, seen } = fakes({ source: [NO_COMMENT, INVENTED_QUOTE] })
  const site = await startConsole({ deps })
  try {
    const { id } = (await site.call('POST', '/api/website-tests', REQUEST)).json()
    const job = await waitFor(jobStatus(site, id), 'the test to be refused')
    assert.equal(job.status, 'error')
    assert.equal(seen.tasks.length, 2, 'one automatic second attempt, and no third')
    assert.match(job.error, /twice/)
    assert.match(job.error, /quotes words that were not written/)
    assert.match(job.error, /Nothing was run/)
    assert.equal(seen.specs.length, 0)
    assert.equal(job.test, null)
  } finally { await site.close() }
})

test('a Checks comment that quotes words such as "process." is not mistaken for unsafe code', async () => {
  const expected = 'The order process. Then a yearly price appears.'
  const source = GOOD.replace('A yearly price appears.', 'The order process.')
  const { deps } = fakes({ source })
  const site = await startConsole({ deps })
  try {
    const { id } = (await site.call('POST', '/api/website-tests', { ...REQUEST, expected })).json()
    assert.equal((await waitFor(jobStatus(site, id), 'the test to be written')).status, 'review')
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
