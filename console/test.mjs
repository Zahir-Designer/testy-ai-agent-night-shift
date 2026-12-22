import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { AgentWorkflowRunner, OmegaRuntime } from '@future-agi/omega-core'
import { assess, counts, load, save } from './investigation.mjs'
import { allowedWrite } from './server.mjs'

test('assertion counts distinguish failures and preserve negative control', () => {
  const rows = [
    { setup: 'fresh-reject', result: 'pass' },
    ...['approve', 'reject'].flatMap(first => {
      const other = first === 'approve' ? 'reject' : 'approve'
      const observed = first === 'approve' ? 'Approved' : 'Rejected'
      return [
        { setup: 'shared', fixture: first, action: first, claimId: 1, position: 1, observed, result: 'pass' },
        { setup: 'shared', fixture: first, action: other, claimId: 1, position: 2, observed, result: 'test-failure' }
      ]
    }),
    { setup: 'isolated', result: 'pass' },
    { setup: 'broken-reject', result: 'test-failure', observed: 'Pending' }
  ]
  assert.equal(assess(rows).verified, true)
  assert.equal(assess([]).verified, false)
  assert.equal(assess(rows.map(row => row.position === 2 ? { ...row, claimId: 2 } : row)).verified, false)
  assert.equal(assess(rows.map(row => row.setup === 'fresh-reject' ? { ...row, result: 'test-failure' } : row)).freshFailure, true)
  assert.equal(assess(rows.filter(r => r.setup !== 'broken-reject')).verified, false)
  assert.equal(assess([...rows, { setup: 'isolated', result: 'test-failure' }]).verified, false)
  assert.deepEqual(counts(rows), { total: 7, passed: 4, failed: 3 })
  for (const [setup, patch] of [
    ['fresh-reject', { result: 'test-failure' }],
    ['shared', { result: 'pass' }],
    ['broken-reject', { result: 'pass' }],
    ['broken-reject', { observed: 'Rejected' }]
  ]) assert.equal(assess(rows.map(row => row.setup === setup ? { ...row, ...patch } : row)).verified, false)
})

test('write boundary rejects missing Origin, foreign sites, hosts and content types', () => {
  const headers = { host: '127.0.0.1:4180', origin: 'http://127.0.0.1:4180', 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' }
  assert.equal(allowedWrite({ headers }), true)
  for (const patch of [{ origin: undefined }, { origin: 'https://evil.example' }, { host: 'evil.example:4180' }, { 'content-type': 'text/plain' }, { 'sec-fetch-site': 'cross-site' }]) {
    assert.equal(allowedWrite({ headers: { ...headers, ...patch } }), false)
  }
})

test('real Omega disk checkpoint skips completed investigator on a new runner', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'testy-checkpoint-'))
  try {
    let investigationCalls = 0, verificationCalls = 0, fail = true
    const makeRuntime = () => {
      const runtime = new OmegaRuntime()
      for (const name of ['investigator', 'verifier']) runtime.tools.register({ name,
        description: name, inputSchema: { type: 'object', properties: {}, additionalProperties: false },
        annotations: { idempotent: true, risk: 'low' },
        execute: async () => {
          if (name === 'investigator') { investigationCalls++; return { evidence: 'saved' } }
          verificationCalls++
          if (fail) throw new Error('simulated interruption')
          return { verified: true }
        }
      })
      return runtime
    }
    const workflow = { id: 'recovery-test', name: 'recovery', entryNodeIds: ['investigator'], outputNodeId: 'verifier',
      nodes: ['investigator', 'verifier'].map(id => ({ id, kind: 'tool', config: { tool: id, arguments: {} } })),
      edges: [{ id: 'handoff', source: 'investigator', target: 'verifier' }] }
    const checkpointPath = join(dir, 'checkpoint.json')
    const first = new AgentWorkflowRunner({ runtime: makeRuntime(), journal: false,
      onCheckpoint: checkpoint => save(checkpointPath, checkpoint) })
    const input = { input: { runId: 'test' }, sessionId: 'test' }
    const result = await first.run(workflow, input)
    assert.equal(result.status, 'failed')
    const checkpoint = await load(checkpointPath)
    assert.ok(checkpoint.completedNodeIds.includes('investigator'))
    fail = false
    const second = new AgentWorkflowRunner({ runtime: makeRuntime(), journal: false })
    const resumed = await second.resume(workflow, input, { checkpoint })
    assert.equal(resumed.status, 'succeeded')
    assert.equal(investigationCalls, 1)
    assert.equal(verificationCalls, 2)
    assert.equal(await load(join(dir, 'missing.json')), null)
  } finally { await rm(dir, { recursive: true, force: true }) }
})
