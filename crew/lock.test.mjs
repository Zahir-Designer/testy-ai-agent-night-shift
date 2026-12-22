import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LockHeldError, acquireLock } from './lock.mjs'

function withTempDir(run) {
  const dir = mkdtempSync(join(tmpdir(), 'testy-lock-'))
  try {
    return run(join(dir, 'shift.lock'))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function deadPid() {
  const child = spawnSync(process.execPath, ['-e', ''])
  return child.pid
}

test('a second process cannot take a lock held by a running process', () => withTempDir(path => {
  const lock = acquireLock(path)
  assert.throws(() => acquireLock(path), error => error instanceof LockHeldError && error.owner === process.pid)
  lock.release()
  assert.equal(existsSync(path), false)
}))

test('a lock left by a process that is gone is taken over', () => withTempDir(path => {
  writeFileSync(path, JSON.stringify({ pid: deadPid(), token: 'old' }))
  const lock = acquireLock(path)
  assert.equal(JSON.parse(readFileSync(path, 'utf8')).pid, process.pid)
  lock.release()
}))

test('a takeover leaves no marker behind, and an orphaned marker does not block the lock', () => withTempDir(path => {
  writeFileSync(path, JSON.stringify({ pid: deadPid(), token: 'old' }))
  mkdirSync(`${path}.takeover`)
  utimesSync(`${path}.takeover`, new Date(0), new Date(0))
  const lock = acquireLock(path)
  lock.release()
  assert.equal(existsSync(`${path}.takeover`), false)
}))

test('releasing a lock that was taken over by someone else leaves it in place', () => withTempDir(path => {
  const lock = acquireLock(path)
  writeFileSync(path, JSON.stringify({ pid: process.pid, token: 'someone else' }))
  lock.release()
  assert.equal(JSON.parse(readFileSync(path, 'utf8')).token, 'someone else')
}))

test('an unreadable lock is treated as held, never silently replaced', () => withTempDir(path => {
  writeFileSync(path, 'not json')
  assert.throws(() => acquireLock(path), LockHeldError)
  assert.equal(readFileSync(path, 'utf8'), 'not json')
}))
