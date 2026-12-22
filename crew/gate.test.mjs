import test from 'node:test'
import assert from 'node:assert/strict'
import { readGate } from './roles/gatekeeper.mjs'

const json = body => ({ ok: true, json: async () => body })

function sonar({ gate = 'OK', total = 4, status = 200 } = {}) {
  const calls = []
  const fetchImpl = async (url, options) => {
    calls.push({ url, headers: options.headers })
    if (status !== 200) return { ok: false, status }
    if (url.includes('qualitygates')) return json({ projectStatus: { status: gate, conditions: [{ status: 'ERROR', metricKey: 'new_coverage' }, { status: 'OK', metricKey: 'x' }] } })
    return json({ total, facets: [{ property: 'severities', values: [{ val: 'MAJOR', count: total }] }] })
  }
  return { fetchImpl, calls }
}

test('not-configured without a project key, and it never calls the network', async () => {
  const { fetchImpl, calls } = sonar()
  const result = await readGate({ env: {}, fetchImpl })
  assert.equal(result.status, 'not-configured')
  assert.equal(calls.length, 0)
})

test('passed only when SonarQube Cloud reports OK, with open issues recorded', async () => {
  const { fetchImpl, calls } = sonar()
  const result = await readGate({ env: { SONAR_PROJECT_KEY: 'team_testy', SONAR_TOKEN: 'secret-token-value' }, fetchImpl })
  assert.equal(result.status, 'passed')
  assert.deepEqual(result.openIssues, { total: 4, bySeverity: { MAJOR: 4 } })
  assert.match(calls[0].url, /sonarcloud\.io\/api\/qualitygates\/project_status\?projectKey=team_testy/)
  assert.equal(calls[0].headers.Authorization, 'Bearer secret-token-value')
  assert.equal(JSON.stringify(result).includes('secret-token-value'), false)
})

test('the token is optional for a public project', async () => {
  const { fetchImpl, calls } = sonar()
  await readGate({ env: { SONAR_PROJECT_KEY: 'team_testy' }, fetchImpl })
  assert.deepEqual(calls[0].headers, {})
})

test('unknown, not failed, while SonarQube has not computed a gate (NONE)', async () => {
  const result = await readGate({ env: { SONAR_PROJECT_KEY: 'k' }, fetchImpl: sonar({ gate: 'NONE' }).fetchImpl })
  assert.equal(result.status, 'unknown')
  assert.equal(result.gateStatus, 'NONE')
  assert.match(result.reason, /not computed/)
})

test('a verified patch is still held while the gate is unknown', async () => {
  const { guard } = await import('./roles/gatekeeper.mjs')
  const files = {
    'patches/c0001-shared-claim.json': { id: 'c0001-shared-claim', suspect: 'shared-claim' },
    'patches/c0001-shared-claim.status.json': { status: 'verified' }
  }
  const written = {}
  const ctx = {
    patrol: 1, log: () => {}, signal: undefined,
    deps: { readGate: async () => ({ status: 'unknown', reason: 'not computed' }) },
    ledger: { run: async (_key, work) => work() },
    store: { list: () => ['c0001-shared-claim.json', 'c0001-shared-claim.status.json'], readJson: name => files[name] ?? null, writeJson: (name, value) => { written[name] = value } }
  }
  const result = await guard(ctx)
  assert.equal(result.gate, 'unknown')
  assert.equal(result.patches['shared-claim'].disposition, 'held')
})

test('failed when the gate is ERROR or WARN, and the failing conditions are named', async () => {
  for (const gate of ['ERROR', 'WARN']) {
    const result = await readGate({ env: { SONAR_PROJECT_KEY: 'k' }, fetchImpl: sonar({ gate }).fetchImpl })
    assert.equal(result.status, 'failed', gate)
    assert.deepEqual(result.failedConditions, ['new_coverage'])
  }
})

test('failed, not passed, when SonarQube Cloud cannot be read', async () => {
  const http = await readGate({ env: { SONAR_PROJECT_KEY: 'k' }, fetchImpl: sonar({ status: 401 }).fetchImpl })
  assert.equal(http.status, 'failed')
  assert.match(http.reason, /HTTP 401/)
  const offline = await readGate({ env: { SONAR_PROJECT_KEY: 'k' }, fetchImpl: async () => { throw new Error('getaddrinfo ENOTFOUND') } })
  assert.equal(offline.status, 'failed')
})
