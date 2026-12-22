// Shifts saved under runs/<id>/: which exist, whether one is running, and how a new one is started or stopped.
import { spawn } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { processIsAlive } from '../crew/lock.mjs'
import { createStore } from '../crew/store.mjs'
import { HttpError, onlyFields } from './guard.mjs'
import { isSafeId, newId } from './ids.mjs'
import { InputError } from './input-error.mjs'

// Two ways to start a shift on the bundled sample app. Publishing is never an option here: it stays off.
export const PRESETS = {
  quick: { title: 'Quick try', summary: 'One round of 3 repetitions per test, about 15 minutes at most.', flags: ['--duration', '15m', '--interval', '30s', '--repetitions', '3', '--patrols', '1'] },
  overnight: { title: 'Overnight shift', summary: 'Rounds every 15 minutes for 6.5 hours, with 6 repetitions per test in each round.', flags: [] }
}

export function readShift(runsDir, id) {
  if (!isSafeId(id)) return null
  const store = createStore(join(runsDir, id))
  const state = store.readJson('shift.json')
  return state ? { store, state } : null
}

// The process named in the lock file, when it is still alive.
function livePid(store) {
  let lock = null
  try {
    lock = store.readJson('shift.lock')
  } catch {
    return null
  }
  return Number.isInteger(lock?.pid) && processIsAlive(lock.pid) ? lock.pid : null
}

// "interrupted" is a shift that says it is running while no process is: it was cut off and can be resumed.
export function shiftStatus({ store, state }) {
  if (livePid(store)) return 'running'
  return state.status === 'running' ? 'interrupted' : state.status
}

export function summarizeShift(entry) {
  const { state } = entry
  return { id: state.id, status: shiftStatus(entry), createdAt: state.createdAt, patrols: state.patrols.length, patrolsFinished: state.patrols.filter(patrol => patrol.endedAt).length }
}

export function listShifts(runsDir) {
  let names = []
  try {
    names = readdirSync(runsDir)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  return names.map(name => readShift(runsDir, name)).filter(Boolean).map(summarizeShift).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

// Starts the shift program in its own process group, so closing the terminal does not end the shift.
export function spawnShiftProcess({ repoRoot, args }) {
  const child = spawn(process.execPath, ['--env-file-if-exists=.env', 'crew/shift-cli.mjs', ...args], { cwd: repoRoot, env: process.env, stdio: 'ignore', detached: true })
  child.unref()
  return {
    stop: () => child.kill('SIGINT'),
    exited: new Promise(resolve => {
      child.once('exit', code => resolve(code))
      child.once('error', () => resolve(-1))
    })
  }
}

function argumentsFor(body, runsDir) {
  if (body.resumeId !== undefined) {
    const entry = readShift(runsDir, body.resumeId)
    if (!entry) throw new HttpError(404, 'There is no such shift to resume.')
    if (shiftStatus(entry) !== 'interrupted' && shiftStatus(entry) !== 'stopped') throw new InputError('Only a stopped or interrupted shift can be resumed.')
    return { id: body.resumeId, args: ['--resume', body.resumeId] }
  }
  const preset = PRESETS[body.preset]
  if (!preset) throw new InputError('Choose Quick try or Overnight shift.')
  const id = newId('shift')
  return { id, args: ['--id', id, ...preset.flags] }
}

// Starts or resumes a shift. It happens only on an explicit `confirmed: true` from a click, and never adds `--publish`.
export function startShift(ctx, body) {
  onlyFields(body, ['preset', 'resumeId', 'confirmed'])
  if (body.confirmed !== true) throw new InputError('A shift starts only after you click Start.')
  if (listShifts(ctx.runsDir).some(shift => shift.status === 'running')) throw new HttpError(409, 'A shift is already running. Wait for it to finish.')
  const { id, args } = argumentsFor(body, ctx.runsDir)
  const slot = ctx.work.begin('shift', id)
  try {
    const child = ctx.deps.spawnShift({ repoRoot: ctx.repoRoot, args })
    slot.controller.signal.addEventListener('abort', () => child.stop(), { once: true })
    child.exited.finally(() => ctx.work.end(slot))
    return { id }
  } catch (error) {
    ctx.work.end(slot)
    throw error
  }
}
