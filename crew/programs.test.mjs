import test from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { TRUSTED_DIRS, findProgram, minimalEnvironment } from './programs.mjs'

function withDir(body) {
  const dir = mkdtempSync(join(tmpdir(), 'testy-programs-'))
  try {
    return body(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('git and patch are found by full path in a system folder, never through PATH', () => {
  for (const name of ['git', 'patch']) {
    const path = findProgram(name)
    assert.ok(TRUSTED_DIRS.some(dir => path === join(dir, name)), path)
  }
})

test('a missing program stops with a message that says what to install and where', () => {
  assert.throws(() => findProgram('testy-no-such-program'), /needs "testy-no-such-program".*not installed in \/usr\/bin or \/bin/)
})

test('a program in a writable folder, or one anybody can overwrite, is not trusted', () => withDir(dir => {
  const program = join(dir, 'tool')
  writeFileSync(program, '#!/bin/sh\n')
  chmodSync(program, 0o755)
  assert.equal(findProgram('tool', [dir]), program)
  chmodSync(program, 0o777)
  assert.throws(() => findProgram('tool', [dir]), /not installed/)
  chmodSync(program, 0o644)
  assert.throws(() => findProgram('tool', [dir]), /not installed/, 'not executable')
}))

test('the child environment holds a fixed PATH and no secrets', () => {
  process.env.SONAR_TOKEN = 'must-not-leak'
  try {
    const env = minimalEnvironment()
    assert.equal(env.PATH, '/usr/bin:/bin')
    assert.ok(!JSON.stringify(env).includes('must-not-leak'))
  } finally {
    delete process.env.SONAR_TOKEN
  }
})
