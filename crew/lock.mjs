import { randomBytes } from 'node:crypto'
import { linkSync, mkdirSync, readFileSync, rmSync, rmdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'

const ORPHANED_TAKEOVER_MS = 10_000

export class LockHeldError extends Error {
  constructor(message, owner) {
    super(message)
    this.name = 'LockHeldError'
    this.owner = owner
  }
}

export function processIsAlive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === 'EPERM'
  }
}

function readOwner(path) {
  try {
    return readFileSync(path, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

// The lock appears complete or not at all: write a private file, then publish it with link().
function publish(path, content) {
  const temporary = `${path}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`
  writeFileSync(temporary, content, { flag: 'wx' })
  try {
    linkSync(temporary, path)
    return true
  } catch (error) {
    if (error.code === 'EEXIST') return false
    throw error
  } finally {
    unlinkSync(temporary)
  }
}

function ownerPid(content) {
  try {
    return Number(JSON.parse(content).pid)
  } catch {
    return Number.NaN
  }
}

// Only one contender at a time may remove a stale lock; the winner re-reads it before removing.
function removeStale(path, staleContent) {
  const marker = `${path}.takeover`
  try {
    mkdirSync(marker)
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
    if (Date.now() - statSync(marker).mtimeMs < ORPHANED_TAKEOVER_MS) return false
    rmdirSync(marker)
    return true
  }
  try {
    if (readOwner(path) !== staleContent) return false
    rmSync(path, { force: true })
    return true
  } finally {
    rmdirSync(marker)
  }
}

// Take the lock for `path`, or throw LockHeldError when a live process holds it.
// A lock left by a process that no longer exists (for example after SIGKILL) is taken over.
export function acquireLock(path, details = {}) {
  const content = JSON.stringify({ pid: process.pid, token: randomBytes(8).toString('hex'), startedAt: new Date().toISOString(), ...details })
  for (let attempt = 0; attempt < 3; attempt++) {
    if (publish(path, content)) return { path, content, release: () => releaseLock(path, content) }
    const existing = readOwner(path)
    if (existing === null) continue
    const pid = ownerPid(existing)
    if (!Number.isFinite(pid)) throw new LockHeldError('The shift lock names no owner, so it is treated as held', null)
    if (processIsAlive(pid)) throw new LockHeldError(`Shift is already running in process ${pid}`, pid)
    if (!removeStale(path, existing)) throw new LockHeldError('Another process is taking over this shift lock', null)
  }
  throw new LockHeldError('Could not take the shift lock', null)
}

export function releaseLock(path, content) {
  if (readOwner(path) === content) rmSync(path, { force: true })
}
