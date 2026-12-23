// Shifts saved under runs/<id>/: which exist, whether one is running, and how a new one is started or stopped.
import { spawn } from 'node:child_process'
import { assertFree } from './busy.mjs'
import { HttpError, onlyFields } from './guard.mjs'
import { newId } from './ids.mjs'
import { InputError } from './input-error.mjs'
import { readShift, roundsFinished, shiftEntries, shiftStatus, shiftTitle } from './shift-state.mjs'

// Two ways to start a shift on the bundled sample app. Publishing is never an option here: it stays off.
export const PRESETS = {
  quick: { title: 'Quick try', summary: 'One round of 3 repetitions per test, about 15 minutes at most.', flags: ['--duration', '15m', '--interval', '30s', '--repetitions', '3', '--patrols', '1'] },
  overnight: { title: 'Overnight shift', summary: 'Rounds every 15 minutes for 6.5 hours, with 6 repetitions per test in each round.', flags: [] }
}

export function summarizeShift(entry) {
  const { state } = entry
  return { id: state.id, status: shiftStatus(entry), title: shiftTitle(state.config), createdAt: state.createdAt, patrols: state.patrols.length, patrolsFinished: roundsFinished(state), roundsFinished: roundsFinished(state) }
}

export const listShifts = runsDir => shiftEntries(runsDir).map(summarizeShift).sort((a, b) => b.createdAt.localeCompare(a.createdAt))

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
  assertFree(ctx)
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
