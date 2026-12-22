// What the live screen shows for one shift, read from the files the crew saves in runs/<id>/.
// Nothing here is guessed: a stage is "done" only when the saved Omega checkpoint says so.
import { summarizeTime } from '../crew/timeline.mjs'
import { patrolKey } from '../crew/roles/common.mjs'
import { shiftStatus } from './shifts.mjs'

// The five agents in the order the crew runs them (crew/shift.mjs). The name is the role name in the log.
export const STAGES = [
  { id: 'investigator', name: 'Investigator', does: 'Runs each test alone and together, many times, and works out why it fails.' },
  { id: 'fixer', name: 'Fixer', does: 'Hands the test and the evidence to Tirion, which repairs it in a separate copy.' },
  { id: 'verifier', name: 'Verifier', does: 'Reruns the repair, then breaks the app on purpose to check the test still catches it.' },
  { id: 'publisher', name: 'Publisher', does: 'Puts a verified repair on its own branch and opens a draft pull request, when publishing is on.' },
  { id: 'gatekeeper', name: 'Gatekeeper', does: 'Reads the SonarQube result and holds the change unless it passed.' }
]

const LOG_LINE = /^(\S+) \[(.+?)\s*\] (.*)$/
const MAX_LOG_LINES = 300

export function parseLog(text) {
  return text.split('\n').map(line => LOG_LINE.exec(line)).filter(Boolean).map(([, at, role, message]) => ({ at, role, message }))
}

function stageStates(finished, working, patrol, checkpoint) {
  const done = new Set(finished ? STAGES.map(stage => stage.id) : (checkpoint?.completedNodeIds ?? []))
  const current = working && patrol && !finished ? STAGES.find(stage => !done.has(stage.id))?.id : null
  return STAGES.map(stage => {
    if (done.has(stage.id)) return 'done'
    return stage.id === current ? 'working' : 'waiting'
  })
}

function latestFor(stage, log) {
  return log.findLast(entry => entry.role === stage.name) ?? null
}

function activityLine({ status, patrol, log, config }) {
  if (status === 'interrupted') return 'The shift was cut off. Resume it and it continues from its last saved step.'
  if (status === 'stopped') return 'The shift was stopped. Resume it and it continues from its last saved step.'
  if (status === 'finished') return 'The shift is finished. Read the morning report.'
  if (status === 'error') return `The shift stopped with an error: ${log.findLast(entry => entry.role === 'Shift' && /error/i.test(entry.message))?.message ?? 'see the log below'}`
  if (!patrol) return 'Getting ready for the first round.'
  if (patrol.endedAt) return `Round ${patrol.n} is finished. Waiting ${Math.round(config.intervalMs / 1000)} seconds before the next round.`
  return log.at(-1)?.message ?? `Round ${patrol.n} has started.`
}

export function buildLiveView(entry, now = Date.now()) {
  const { store, state } = entry
  const status = shiftStatus(entry)
  const log = parseLog(store.readText('night-shift.log', ''))
  const patrol = state.patrols.at(-1) ?? null
  const checkpoint = patrol ? store.readJson(`patrols/${patrolKey(patrol.n)}/checkpoint.json`) : null
  const states = stageStates(Boolean(patrol?.endedAt), status === 'running', patrol, checkpoint)
  const time = summarizeTime(state, now)
  return {
    id: state.id,
    status,
    activity: activityLine({ status, patrol, log, config: state.config }),
    round: patrol ? { n: patrol.n, of: state.config.maxPatrols ?? null, finished: Boolean(patrol.endedAt) } : null,
    stages: STAGES.map((stage, index) => ({ ...stage, state: states[index], latest: latestFor(stage, log) })),
    elapsed: { workingMs: time.activeMs, budgetMs: state.config.durationMs, downtimeMs: time.downtimeMs, wallMs: time.wallMs, sessions: time.sessions },
    publishing: state.config.publish === true,
    log: log.slice(-MAX_LOG_LINES)
  }
}
