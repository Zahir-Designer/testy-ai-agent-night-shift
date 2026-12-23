// Reads `night-shift.log`: every real test run, in the order it happened, and the important moments of the shift.
const LINE = /^(\d{4}-\d\d-\d\dT[\d:.]+Z) \[(\w+)\s*\] (.*)$/
const RUN = /^([\w-]+) (alone|together)(?: "(.*)")? seed (\d+): (\d+)\/(\d+) passed$/

export function parseLog(text) {
  return String(text ?? '').split('\n').flatMap(line => {
    const match = LINE.exec(line)
    return match ? [{ at: match[1], role: match[2], message: match[3] }] : []
  })
}

// How many real runs the log records, for every test file together.
export const countRuns = entries => entries.filter(entry => entry.role === 'Investigator' && RUN.test(entry.message)).length

// One entry for each run of a test file: the runs of all its tests together, or the runs of its only test. It passed when
// every test in it passed.
export function runsOf(entries, suspectId) {
  const runs = entries.flatMap(entry => {
    const match = entry.role === 'Investigator' ? RUN.exec(entry.message) : null
    return match && match[1] === suspectId ? [{ at: entry.at, setup: match[2], passed: Number(match[5]), total: Number(match[6]) }] : []
  })
  const together = runs.filter(run => run.setup === 'together')
  return (together.length > 0 ? together : runs).map(run => ({ at: run.at, ok: run.passed === run.total }))
}

const afterProposal = (entries, from, test) => entries.find(entry => entry.at >= from && test(entry))

// Seconds Tirion spent, and seconds TESTY needed to prove the repair, for one patch.
export function repairTimes(entries, patchId) {
  const handed = entries.find(entry => entry.role === 'Fixer' && entry.message.includes(`(call ${patchId},`))
  const proposed = entries.find(entry => entry.role === 'Fixer' && entry.message === `Tirion proposed patch ${patchId}`)
  const proved = proposed && afterProposal(entries, proposed.at, entry => entry.role === 'Verifier' && entry.message.startsWith(`${patchId}: `))
  // Another repair may be proved first in the same round; its finish is where this proof began.
  const began = proved ? entries.filter(entry => entry.role === 'Verifier' && entry.at >= proposed.at && entry.at < proved.at).at(-1) ?? proposed : null
  const gap = (from, to) => (from && to ? Date.parse(to.at) - Date.parse(from.at) : null)
  return { tirionMs: gap(handed, proposed), proofMs: gap(began, proved), proposedAt: proposed?.at ?? null, provedAt: proved?.at ?? null, verdict: proved?.message.split(': ')[1] ?? null }
}

const GATE = /^SonarQube for pull request #(\d+): ([\w-]+)\. ?(.*)$/
const MAIN_GATE = /^Quality gate ([\w-]+)\. ?(.*)$/
const CAUSE = /^([\w-]+): ([\w-]+)\. (.*)$/
const SESSION = /^Session (\d+) started(?: after an earlier session that (was interrupted|ended) at (\S+))?$/
const SESSION_ENDED = /^Session \d+ ended: ([\w-]+)$/
const SHIFT_ERROR = /^Shift stopped by an unexpected error: (.*)$/
const ROUND_DONE = /^Patrol (\d+) complete$/
const PROPOSED = /^Tirion proposed patch (\S+)$/

// What a session line says: the first start, or a start after a stop.
function sessionMoment([, , how, when], clockTime) {
  if (!how) return ['The shift started', 'From here, TESTY worked by itself.']
  const before = how === 'was interrupted' ? 'been cut off' : 'stopped'
  return ['TESTY started again', `It had ${before} at ${clockTime(when)}.`]
}

function stopMoment(how) {
  if (how === 'error') return ['TESTY was stopped', 'It stopped because of an error.']
  return ['TESTY was stopped', 'It was stopped before the shift was finished.']
}

// Each handler takes the state of the walk and one log line of its role, and adds the moments that line makes.
function handleShift(state, { at, message }) {
  const session = SESSION.exec(message)
  if (session) state.add(at, ...sessionMoment(session, state.clockTime))
  const ended = SESSION_ENDED.exec(message)
  if (ended && ended[1] !== 'finished') state.add(at, ...stopMoment(ended[1]))
  const error = SHIFT_ERROR.exec(message)
  if (error) state.add(at, 'TESTY stopped because of an error', error[1])
  const round = ROUND_DONE.exec(message)
  if (round) state.lastRound = { at, n: Number(round[1]) }
}

function handleInvestigator(state, { at, message }) {
  const found = CAUSE.exec(message)
  if (!found) return
  const [, id, cause, text] = found
  if (cause === 'inconclusive') {
    state.unsureAbout.add(id)
    return
  }
  const key = `${id}|${cause}`
  if (state.seenCause.has(key)) return
  state.seenCause.add(key)
  const words = state.describeCause(cause, text)
  const earlier = state.unsureAbout.has(id) ? ' Earlier rounds could not explain this one, so TESTY said "not sure" and tried again.' : ''
  state.add(at, words.found, `${words.foundNote}${earlier}`)
}

function tookText(ms) {
  if (ms === null) return 'Its time was not recorded.'
  return `It took ${Math.max(1, Math.round(ms / 1000))} seconds.`
}

function repairMoment(repair, times, clockTime) {
  const took = tookText(times.tirionMs)
  if (repair.verified) return ['Tirion repaired a test', `${repair.title}. ${took} The proof was ready at ${clockTime(times.provedAt)}.`]
  const end = repair.verdict === 'rejected' ? 'TESTY turned it down.' : 'It is not proved.'
  return ['Tirion proposed a repair', `${repair.title}. ${took} ${end}`]
}

function handleFixer(state, { at, message }) {
  const proposed = PROPOSED.exec(message)
  if (!proposed || state.seenRepair.has(proposed[1])) return
  const patchId = proposed[1]
  state.seenRepair.add(patchId)
  const times = repairTimes(state.entries, patchId)
  state.add(at, ...repairMoment(state.repairs(patchId), times, state.clockTime))
}

function gateOf(message) {
  const pull = GATE.exec(message)
  if (pull) return { key: `pull request ${pull[1]}`, status: pull[2], detail: pull[3] }
  const main = MAIN_GATE.exec(message)
  return main ? { key: 'the main code', status: main[1], detail: main[2] } : null
}

function handleGatekeeper(state, { at, message }) {
  const gate = gateOf(message)
  if (!gate || state.gate.get(gate.key) === gate.status) return
  state.gate.set(gate.key, gate.status)
  state.add(at, `SonarQube ${gate.status} ${gate.key}`, gate.detail || 'No more detail was recorded.')
}

// One small function for each role's messages, chosen by role. A role that is not here makes no moment.
const HANDLERS = new Map([
  ['Shift', handleShift],
  ['Investigator', handleInvestigator],
  ['Fixer', handleFixer],
  ['Gatekeeper', handleGatekeeper]
])

// The moments of a shift, in order: start, each cause found, each repair, each SonarQube result, each stop and restart,
// and the last round that finished. Repeats of the same fact in later rounds are left out.
export function shiftMoments(entries, { describeCause, repairs, clockTime, running }) {
  const moments = []
  const state = {
    entries, describeCause, repairs, clockTime,
    add: (at, title, note) => moments.push({ at, title, note }),
    seenCause: new Set(), unsureAbout: new Set(), seenRepair: new Set(), gate: new Map(), lastRound: null
  }
  for (const entry of entries) HANDLERS.get(entry.role)?.(state, entry)
  const { lastRound } = state
  if (lastRound) state.add(lastRound.at, `Finished round ${lastRound.n}`, running ? 'This is the latest round that finished so far.' : 'This was the last round that finished.')
  return moments.sort((a, b) => a.at.localeCompare(b.at))
}
