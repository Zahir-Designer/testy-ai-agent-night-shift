import test from 'node:test'
import assert from 'node:assert/strict'
import { createCleaner } from './report-safe.mjs'

test('the cleaner hides the project folder, settings, secrets and folders outside the project, as before', () => {
  const clean = createCleaner({ projectRoot: '/Users/someone/project//', hide: ['sk-secret'] })
  const cleaned = clean('OPENAI_API_KEY=sk-secret-value-123 in /Users/someone/project/a.js and /Users/other/.ssh/id_rsa and ~/notes and ../up')
  assert.equal(cleaned, 'OPENAI_API_KEY=[hidden] in a.js and a folder outside the project and a folder outside the project and a folder outside the project')
  assert.equal(createCleaner({ projectRoot: '/Users/someone/project' })('see /Users/someone/project'), 'see the project folder')
})

test('a project folder of 50,000 characters full of slashes is cleaned in under 200 ms', () => {
  const started = performance.now()
  const clean = createCleaner({ projectRoot: `/a${'/'.repeat(50_000)}b` })
  assert.equal(clean('plain words'), 'plain words')
  assert.ok(performance.now() - started < 200, 'cleaning took too long')
})
