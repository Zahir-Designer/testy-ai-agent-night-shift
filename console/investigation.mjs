import { mkdir, readFile, writeFile, rename, appendFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { chromium } from '@playwright/test'
import { AgentWorkflowRunner, OmegaRuntime } from '@future-agi/omega-core'
import { createExpenseServer } from '../demo/server.mjs'

export async function load(path, fallback = null) {
  try { return JSON.parse(await readFile(path, 'utf8')) } catch (error) {
    if (error.code === 'ENOENT') return fallback
    throw error
  }
}
export async function save(path, value) {
  await writeFile(`${path}.tmp`, JSON.stringify(value, null, 2))
  await rename(`${path}.tmp`, path)
}
export function counts(rows) {
  return { total: rows.length, passed: rows.filter(r => r.result === 'pass').length,
    failed: rows.filter(r => r.result === 'test-failure').length }
}
export function assess(rows) {
  const group = name => rows.filter(r => r.setup === name)
  const fresh = group('fresh-reject')
  const shared = group('shared')
  const isolated = group('isolated')
  const control = group('broken-reject')
  const pairs = Map.groupBy(shared, row => row.fixture)
  const confirmedOrders = new Set()
  const hasInterference = pairs.size > 0 && [...pairs.values()].every(pair => {
    const [first, second] = pair
    if (pair.length !== 2 || first.claimId !== second.claimId || first.action === second.action ||
        first.position !== 1 || second.position !== 2 || first.result !== 'pass' ||
        second.result !== 'test-failure' || first.observed !== second.observed) return false
    confirmedOrders.add(first.action)
    return true
  })
  const verified = hasInterference && confirmedOrders.size === 2 &&
    fresh.length > 0 && fresh.every(row => row.result === 'pass') &&
    isolated.length > 0 && isolated.every(row => row.result === 'pass') &&
    control.length > 0 && control.every(row => row.result === 'test-failure' && row.observed === 'Pending')
  const freshFailure = fresh.some(row => row.result === 'test-failure')
  let nextAction = 'Repeat the comparison and inspect the individual observations before changing code.'
  if (verified) nextAction = 'Create a fresh pending receipt in each test. Keep the checks for Approved and Rejected. Review the test setup change.'
  else if (freshFailure) nextAction = 'Reject failed on a new pending receipt. Inspect the app’s Reject handler and keep the failing test.'
  return { verified, freshFailure, nextAction,
    counts: Object.fromEntries(['fresh-reject', 'shared', 'isolated', 'broken-reject'].map(k => [k, counts(group(k))])) }
}

// Each completed trial is an atomic artifact. Interrupted trials may be repeated;
// completed trials and Omega supersteps are reused, never relabelled as new observations.
export async function executeRun(dir, state, notify = () => {}) {
  await mkdir(dir, { recursive: true })
  const log = async message => {
    const entry = { at: new Date().toISOString(), message }
    await appendFile(join(dir, 'events.jsonl'), JSON.stringify(entry) + '\n')
    notify(entry)
  }
  const fixtureHash = createHash('sha256').update(await readFile(new URL('../demo/server.mjs', import.meta.url))).digest('hex')
  if (state.fixtureHash && state.fixtureHash !== fixtureHash) throw new Error('Fixture changed: start a new run')
  state.fixtureHash = fixtureHash
  await save(join(dir, 'run.json'), state)
  let browser
  const trial = async (setup, repetition, order) => {
    const key = `${setup}-${repetition}-${order.join('-')}`
    const path = join(dir, `${key}.json`)
    const existing = await load(path)
    if (existing) return existing
    const server = createExpenseServer({ brokenReject: setup === 'broken-reject' })
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve) })
    const base = `http://127.0.0.1:${server.address().port}`
    let context
    try {
      context = await browser.newContext()
      const create = async () => {
        const response = await context.request.post(`${base}/claims`)
        if (response.status() !== 201) throw new Error('Claim creation failed')
        return (await response.json()).id
      }
      const sharedId = setup === 'shared' ? await create() : null
      const pages = await Promise.all(order.map(async action => {
        const id = sharedId ?? await create()
        const page = await context.newPage()
        await page.goto(`${base}/claims/${id}`)
        return { action, id, page }
      }))
      const observe = async (item, position) => {
        // Both shared pages were opened while Pending; force the chosen action order.
        await item.page.getByRole('button', { name: item.action === 'approve' ? 'Approve' : 'Reject', exact: true }).click()
        const observed = (await item.page.getByRole('status').innerText()).trim()
        const expected = item.action === 'approve' ? 'Approved' : 'Rejected'
        return { evidenceId: `${key}-${position}`, setup, repetition, fixture: key,
          claimId: item.id, action: item.action, order, position: position + 1, expected, observed,
          result: observed === expected ? 'pass' : 'test-failure', expectedFailure: (setup === 'shared' && position > 0) || setup === 'broken-reject', at: new Date().toISOString() }
      }
      const rows = []
      if (setup === 'isolated') {
        rows.push(...await Promise.all(pages.map((item, position) => observe(item, position))))
      } else {
        for (const [position, item] of pages.entries()) rows.push(await observe(item, position))
      }
      await save(path, rows)
      await log(`Completed ${key}: ${counts(rows).passed}/${rows.length} assertions passed`)
      return rows
    } finally {
      try { await context?.close() } finally { await new Promise(resolve => server.close(resolve)) }
    }
  }
  const collect = async setups => {
    const rows = []
    for (let i = 1; i <= state.attempts; i++) {
      for (const setup of setups) {
        const orders = setup === 'shared' || setup === 'isolated' ? [['approve', 'reject'], ['reject', 'approve']] : [['reject']]
        for (const order of orders) rows.push(...await trial(setup, i, order))
      }
    }
    return rows
  }
  const runtime = new OmegaRuntime()
  let investigatorRows = await load(join(dir, 'investigator.json'), [])
  let allRows = await load(join(dir, 'evidence.json'), [])
  for (const [name, execute] of Object.entries({
    investigator: async () => {
      investigatorRows = await collect(['fresh-reject', 'shared'])
      await save(join(dir, 'investigator.json'), investigatorRows)
      await log('Handoff: investigator evidence saved; verifier checks isolation and negative control')
      return { evidence: 'investigator.json', counts: counts(investigatorRows) }
    },
    verifier: async () => {
      allRows = [...investigatorRows, ...await collect(['isolated', 'broken-reject'])]
      await save(join(dir, 'evidence.json'), allRows)
      return assess(allRows)
    }
  })) runtime.tools.register({ name, description: name === 'investigator' ? 'Gather fresh and shared receipt evidence' : 'Verify isolated receipts and broken Reject control',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { risk: 'low', idempotent: true }, execute })
  const workflow = { id: 'testy-local-v1', name: 'Expense interference investigation',
    nodes: ['investigator', 'verifier'].map(id => ({ id, kind: 'tool', config: { tool: id, arguments: {} } })),
    edges: [{ id: 'handoff', source: 'investigator', target: 'verifier' }], entryNodeIds: ['investigator'], outputNodeId: 'verifier' }
  const runner = new AgentWorkflowRunner({ runtime, journal: false, durability: 'sync',
    onCheckpoint: checkpoint => save(join(dir, 'checkpoint.json'), checkpoint),
    onEvent: event => log(`${event.kind}${event.nodeId ? ` · ${event.nodeId}` : ''}`) })
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true })
    if (state.browser && state.browser !== browser.version()) throw new Error('Chrome version changed. Start a new run for comparable results.')
    state.browser = browser.version()
    await save(join(dir, 'run.json'), state)
    const checkpoint = await load(join(dir, 'checkpoint.json'))
    const input = { input: { runId: state.id }, sessionId: state.id }
    const output = checkpoint ? await runner.resume(workflow, input, { checkpoint }) : await runner.run(workflow, input)
    await save(join(dir, 'omega.json'), output)
    if (output.status !== 'succeeded') throw new Error(`Omega workflow ${output.status}; inspect omega.json`)
    const result = assess(allRows)
    const report = `# TESTY morning report\n\nRun: ${state.id}\nFixture SHA-256: ${fixtureHash}\nChrome: ${state.browser}\n\n${result.nextAction}\n\n${Object.entries(result.counts).map(([k,v]) => `- ${k}: ${v.passed} passed, ${v.failed} test failures, ${v.total} assertions`).join('\n')}\n\nShared trials deliberately order two pages opened on the same Pending claim; this demonstrates interference, not an unbiased race-frequency estimate. IDs are scoped to each trial fixture. Expected failures are assertion outcomes, not infrastructure errors.\n\nThe code suggestion is for developer review. This local experiment measures behavior on the fixture. A source patch, pull request and SonarQube result require a separate review workflow.\n`
    await writeFile(join(dir, 'report.md'), report)
    Object.assign(state, { status: 'complete', result, endedAt: new Date().toISOString() })
  } catch (error) {
    Object.assign(state, { status: 'error', error: error.message, errorKind: 'infrastructure', endedAt: new Date().toISOString() })
    await log(`Infrastructure error: ${error.message}`)
  } finally {
    await browser?.close()
    await save(join(dir, 'run.json'), state)
  }
}
