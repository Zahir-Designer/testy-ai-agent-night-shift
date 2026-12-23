import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { AgentWorkflowRunner, OmegaRuntime } from '@future-agi/omega-core'
import { createLog } from './log.mjs'
import { acquireLock } from './lock.mjs'
import { runPlaywright } from './playwright.mjs'
import { DEFAULT_PROOF_RUNS } from './proof-seeds.mjs'
import { createRedactor } from './redact.mjs'
import { sleep } from './sleep.mjs'
import { writeReport } from './report.mjs'
import { SONAR_WAIT_DEFAULTS, guard, readGate } from './roles/gatekeeper.mjs'
import { patrolKey } from './roles/common.mjs'
import { repair } from './roles/fixer.mjs'
import { investigate } from './roles/investigator.mjs'
import { publish } from './roles/publisher.mjs'
import { verify } from './roles/verifier.mjs'
import { githubSettings } from './github.mjs'
import { createResumeNotes } from './resume-notes.mjs'
import { readPullRequestGate } from './sonar-pull-request.mjs'
import { createLedger, createStore } from './store.mjs'
import { activeMs } from './timeline.mjs'
import { createSignInNotes } from './sign-in-notes.mjs'
import { RECONNECT_DEFAULTS, runTirion, tirionSettings } from './tirion.mjs'
import { SIGN_IN_CHECK_DEFAULTS, checkTirionSignIn } from './tirion-sign-in.mjs'
import { checkTirionAtStart } from './tirion-start-check.mjs'

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url))
const HOUR_MS = 3_600_000
const MINUTE_MS = 60_000
const DEFAULTS = {
  durationMs: 6.5 * HOUR_MS,
  intervalMs: 15 * MINUTE_MS,
  repetitions: 6,
  maxPatrols: null,
  proofRuns: DEFAULT_PROOF_RUNS,
  maxTirionCalls: 6,
  tirionTimeoutMs: 15 * MINUTE_MS,
  tirionReconnectWaitMs: RECONNECT_DEFAULTS.waitMs,
  tirionCheckTimeoutMs: SIGN_IN_CHECK_DEFAULTS.timeoutMs,
  publish: false,
  sonarWaitMs: SONAR_WAIT_DEFAULTS.waitMs,
  sonarPollMs: SONAR_WAIT_DEFAULTS.pollMs,
  heartbeatMs: 5000
}
// Five roles, in order. Each hands its result to the next through files under runs/<shift>/.
const ROLES = [
  ['investigator', 'Run each suspect alone and together, and classify from observed evidence', investigate],
  ['fixer', 'Ask Tirion for a test-only repair in an isolated copy', repair],
  ['verifier', 'Review the patch, repeat the patched test, and check a broken app is still caught', verify],
  ['publisher', 'Put a verified patch on its own branch and open one draft pull request, when publishing is on', publish],
  ['gatekeeper', 'Read the SonarQube result for the pull request and hold the patch unless it passed', guard]
]

export function defaultDeps(env = process.env) {
  return {
    runPlaywright, runTirion, checkTirionSignIn, tirionSettings: tirionSettings(env), github: githubSettings(env),
    readGate: () => readGate({ env }), readPullRequestGate: options => readPullRequestGate({ env, ...options })
  }
}

function patrolWorkflow() {
  return {
    id: 'testy-night-crew-v1',
    name: 'TESTY night crew patrol',
    nodes: ROLES.map(([id]) => ({ id, kind: 'tool', config: { tool: id, arguments: {} } })),
    edges: ROLES.slice(1).map(([id], index) => ({ id: `handoff-${ROLES[index][0]}-${id}`, source: ROLES[index][0], target: id })),
    entryNodeIds: [ROLES[0][0]],
    outputNodeId: ROLES.at(-1)[0]
  }
}

const stamp = () => new Date().toISOString()

function openSession(state) {
  const last = state.sessions.at(-1)
  if (last && !last.endedAt) Object.assign(last, { endedAt: last.lastBeat, endReason: 'interrupted' })
  const session = { n: state.sessions.length + 1, pid: process.pid, startedAt: stamp(), lastBeat: stamp() }
  state.sessions.push(session)
  return session
}

function loadState(store, settings) {
  const saved = store.readJson('shift.json')
  if (settings.resume && !saved) throw new Error(`No saved shift "${settings.id}" to resume`)
  if (!settings.resume && saved) throw new Error(`Shift "${settings.id}" already exists; continue it with --resume ${settings.id}`)
  if (saved) return saved
  const config = Object.fromEntries(Object.keys(DEFAULTS).map(key => [key, settings[key] ?? DEFAULTS[key]]))
  return { id: settings.id, createdAt: stamp(), status: 'running', config, sessions: [], patrols: [], reusedSteps: 0 }
}

function runtimeFor(ctx) {
  const runtime = new OmegaRuntime()
  for (const [name, description, role] of ROLES) {
    runtime.tools.register({
      name,
      description,
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { risk: 'low', idempotent: true },
      execute: () => role(ctx)
    })
  }
  return runtime
}

// One patrol is one Omega workflow run. Its checkpoint is saved after every role, so a restart skips
// roles that finished; inside a role, every finished step is a file and is not run again.
async function runPatrol(env, patrol) {
  const { store, state, log } = env
  const key = patrolKey(patrol.n)
  const ctx = { ...env, config: state.config, patrol: patrol.n, tirionHold: false }
  const checkpointFile = `patrols/${key}/checkpoint.json`
  const runner = new AgentWorkflowRunner({
    runtime: runtimeFor(ctx),
    journal: false,
    durability: 'sync',
    onCheckpoint: checkpoint => store.writeJson(checkpointFile, checkpoint),
    onEvent: event => event.nodeId && log('Shift', `Omega ${event.kind} · ${event.nodeId}`)
  })
  const input = { input: { shiftId: state.id, patrol: patrol.n }, sessionId: `${state.id}-${key}` }
  const checkpoint = store.readJson(checkpointFile)
  log('Shift', `Patrol ${patrol.n} ${checkpoint ? 'resumed from its saved checkpoint' : 'started'}`)
  if (checkpoint) env.resumeNotes.reusedRoles(key, checkpoint.completedNodeIds)
  const output = checkpoint ? await runner.resume(patrolWorkflow(), input, { checkpoint }) : await runner.run(patrolWorkflow(), input)
  if (env.signal.aborted) return false
  Object.assign(patrol, { endedAt: stamp(), status: output.status === 'succeeded' ? 'complete' : 'failed' })
  if (patrol.status === 'failed') patrol.error = String(output.error?.message ?? output.status)
  log('Shift', `Patrol ${patrol.n} ${patrol.status}`)
  return true
}

function canStartPatrol(state) {
  const { durationMs, maxPatrols } = state.config
  return activeMs(state, Date.now()) < durationMs && !(maxPatrols && state.patrols.length >= maxPatrols)
}

function waitBeforeNextPatrol(state) {
  const last = state.patrols.at(-1)
  if (!last?.endedAt) return 0
  const remaining = state.config.durationMs - activeMs(state, Date.now())
  return Math.max(0, Math.min(state.config.intervalMs - (Date.now() - Date.parse(last.endedAt)), remaining))
}

async function patrolLoop(env) {
  const { state, save, log, signal } = env
  while (!signal.aborted) {
    let patrol = state.patrols.find(item => !item.endedAt)
    if (!patrol) {
      if (!canStartPatrol(state)) return
      await sleep(waitBeforeNextPatrol(state), signal)
      if (signal.aborted || !canStartPatrol(state)) return
      patrol = { n: state.patrols.length + 1, startedAt: stamp() }
      state.patrols.push(patrol)
      save()
    }
    if (await runPatrol(env, patrol)) {
      save()
      writeReport(env.store, state)
      log('Reporter', `Morning report updated after patrol ${patrol.n}`)
    }
  }
}

async function runLocked(settings, dir) {
  const store = createStore(dir, createRedactor({ repoRoot: settings.repoRoot }))
  const state = loadState(store, settings)
  const log = createLog(store, { echo: settings.echo })
  const session = openSession(state)
  const save = () => store.writeJson('shift.json', state)
  const beat = setInterval(() => {
    session.lastBeat = stamp()
    save()
  }, state.config.heartbeatMs)
  const resumeNotes = createResumeNotes(log, { active: Boolean(settings.resume) })
  const noteReused = key => {
    state.reusedSteps++
    log('Shift', `Finished step ${key} reused, not repeated`)
    resumeNotes.reused(key)
  }
  const ledger = createLedger(store, { onReuse: noteReused, onStart: key => resumeNotes.started(key) })
  const env = {
    repoRoot: settings.repoRoot, store, ledger, state, save, log, signal: settings.signal, resumeNotes, noteReused, signIn: createSignInNotes(store, log), noteStarted: key => resumeNotes.started(key),
    workDir: join(dir, 'work'), sampleDir: join(settings.repoRoot, 'sample'), deps: { ...defaultDeps(), ...settings.deps }
  }
  state.status = 'running'
  const previous = state.sessions.at(-2)
  log('Shift', `Session ${session.n} started${previous ? ` after an earlier session that ${previous.endReason === 'interrupted' ? 'was interrupted' : 'ended'} at ${previous.endedAt}` : ''}`)
  save()
  try {
    await checkTirionAtStart({ ...env, config: state.config }, (state.patrols.find(patrol => !patrol.endedAt) ?? { n: state.patrols.length + 1 }).n)
    await patrolLoop(env)
    state.status = settings.signal.aborted ? 'stopped' : 'finished'
  } catch (error) {
    state.status = 'error'
    log('Shift', `Shift stopped by an unexpected error: ${error.message}`)
    throw error
  } finally {
    clearInterval(beat)
    Object.assign(session, { endedAt: stamp(), endReason: state.status === 'finished' ? 'finished' : state.status, resumed: resumeNotes.finish() })
    save()
    writeReport(store, state)
    log('Shift', `Session ${session.n} ended: ${session.endReason}`)
  }
  return state
}

// Runs (or resumes) one shift under runs/<id>. A second process for the same id is refused.
export async function runShift(options) {
  const settings = { repoRoot: REPO_ROOT, echo: false, signal: new AbortController().signal, ...options }
  const dir = join(settings.runsDir ?? join(settings.repoRoot, 'runs'), settings.id)
  if (settings.resume && !existsSync(join(dir, 'shift.json'))) throw new Error(`No saved shift "${settings.id}" to resume`)
  mkdirSync(dir, { recursive: true })
  const lock = acquireLock(join(dir, 'shift.lock'), { shift: settings.id })
  try {
    return await runLocked(settings, dir)
  } finally {
    lock.release()
  }
}
