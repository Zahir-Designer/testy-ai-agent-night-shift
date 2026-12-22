import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { newId } from './ids.mjs'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const ignored = path => spawnSync('git', ['check-ignore', '--quiet', path], { cwd: repoRoot }).status === 0

// A website or project job can hold details of a private site or project, so Git must never offer it for a commit.
test('saved website and project jobs, and everything in them, are ignored by Git', () => {
  for (const kind of ['web', 'project']) {
    const folder = `runs/${newId(kind)}`
    assert.equal(ignored(`${folder}/job.json`), true, folder)
    assert.equal(ignored(`${folder}/suite/site-test.mjs`), true, folder)
  }
})

test('shifts are not hidden by the same rule', () => {
  assert.equal(ignored(`runs/${newId('shift')}/morning-report.md`), false)
})
