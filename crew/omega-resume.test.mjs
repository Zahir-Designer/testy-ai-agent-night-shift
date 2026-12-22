import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { AgentWorkflowRunner, OmegaRuntime } from '@future-agi/omega-core'
import { createStore } from './store.mjs'

// The night crew depends on one promise of Omega: a new runner given a saved checkpoint skips the roles that finished.
test('real Omega disk checkpoint skips completed investigator on a new runner', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'testy-checkpoint-'))
  try {
    const store = createStore(dir)
    let investigationCalls = 0
    let verificationCalls = 0
    let fail = true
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
    const first = new AgentWorkflowRunner({ runtime: makeRuntime(), journal: false, onCheckpoint: checkpoint => store.writeJson('checkpoint.json', checkpoint) })
    const input = { input: { runId: 'test' }, sessionId: 'test' }
    assert.equal((await first.run(workflow, input)).status, 'failed')
    const checkpoint = store.readJson('checkpoint.json')
    assert.ok(checkpoint.completedNodeIds.includes('investigator'))
    fail = false
    const second = new AgentWorkflowRunner({ runtime: makeRuntime(), journal: false })
    const resumed = await second.resume(workflow, input, { checkpoint })
    assert.equal(resumed.status, 'succeeded')
    assert.equal(investigationCalls, 1)
    assert.equal(verificationCalls, 2)
    assert.equal(store.readJson('missing.json'), null)
  } finally { await rm(dir, { recursive: true, force: true }) }
})
