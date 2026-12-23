import { beforeAfter, codeBlock } from './diff-view.mjs'
import { findings } from './findings.mjs'
import { attentionRank } from './measures.mjs'
import { morningGreeting } from './morning-greeting.mjs'
import { plainWords } from './plain-words.mjs'
import { causeChangeLines, cleanRunLines, measureLines, measuresOf, sharedRecordLines } from './report-measures.mjs'
import { publicationNeed, publicationsBySuspect, publishingLines, pullRequestLines } from './report-publishing.mjs'
import { latestPatch, patrolKey } from './roles/common.mjs'
import { readSignIn } from './sign-in-notes.mjs'
import { SUSPECTS } from './suspects.mjs'
import { formatDuration, summarizeTime } from './timeline.mjs'

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : (/ch$/.test(word) ? 'es' : 's')}`

function latestRoleResult(store, state, role, suspectId) {
  for (const patrol of [...state.patrols].reverse()) {
    const value = store.readJson(`patrols/${patrolKey(patrol.n)}/${role}.json`)?.[suspectId]
    if (value) return value
  }
  return null
}

function causeLine(items) {
  const latest = items.at(-1)
  const same = items.filter(item => item.finding.cause === latest.finding.cause).length
  return `**Cause: ${latest.finding.cause}.** ${latest.finding.reason} (Same conclusion in ${same} of ${plural(items.length, 'patrol')}.)`
}

function exampleLine(items) {
  const example = items.flatMap(item => item.finding.failures ?? []).find(failure => failure.claimIds.length > 0)
  if (!example) return null
  const order = example.actions.map(action => `${action.action} on claim #${action.claimId} (${action.before} to ${action.after})`).join(', then ')
  return `Evidence: in a failing attempt (${example.setup}, seed ${example.seed}) the app recorded ${order || 'no decision'}; claim IDs seen: ${example.claimIds.map(id => `#${id}`).join(', ')}.`
}

// What failed, when, and under what conditions (rule book section 6), from the saved findings.
function circumstanceLines(suspect, items) {
  const found = items.filter(item => item.finding.startedAt)
  if (found.length === 0) return []
  const lines = [...new Set(items.flatMap(item => item.finding.failingLines ?? []))].sort((a, b) => a - b)
  const rounds = items.map(item => item.finding.round ?? item.patrol)
  const start = found.map(item => item.finding.startedAt).sort()[0]
  const finish = found.map(item => item.finding.finishedAt).sort().at(-1)
  const { conditions: c } = found.at(-1).finding
  return [
    `- What failed: ${lines.length > 0 ? `\`sample/${suspect.file}\`, line ${lines.join(', ')}` : `no failing line was recorded in \`sample/${suspect.file}\``}.`,
    `- When: started ${start}, finished ${finish}; round ${rounds.join(', ')}.`,
    `- Conditions: app fixture ${c.appFixture}, browser ${c.browser}, seeds ${[...new Set(found.map(item => item.finding.conditions.seeds))].join(', ')}, ${c.runner}; app variant ${c.appVariant}.`,
    ''
  ]
}

function diffStat(diff) {
  const lines = diff.split('\n')
  return { added: lines.filter(line => line.startsWith('+') && !line.startsWith('+++')).length, removed: lines.filter(line => line.startsWith('-') && !line.startsWith('---')).length }
}

function patchLines(store, patch) {
  const diff = store.readText(`patches/${patch.id}.diff`) ?? ''
  const stat = diffStat(diff)
  const { before, after } = beforeAfter(diff)
  const lines = [
    `Tirion changed only \`${patch.file}\`: ${stat.added} lines added, ${stat.removed} removed (\`patches/${patch.id}.diff\`).`,
    '',
    'Before:', ...codeBlock(before),
    'After:', ...codeBlock(after),
    ''
  ]
  const status = patch.status
  if (!status) return [...lines, 'The patch has not been verified yet.']
  if (status.fixed) lines.push(`Patched test: passed ${status.fixed.passed} of ${status.fixed.total} repeated runs. Broken Reject app still caught in ${status.broken.caught} of ${status.broken.total} runs.`)
  lines.push(`Verifier: **${status.status}**${status.reasons?.length ? ` — ${status.reasons.join(' ')}` : ''}`)
  return lines
}

function suspectSection(ctx, suspect) {
  const { store, state } = ctx
  const items = findings(store, state, suspect.id)
  const lines = [`### ${suspect.file}`, '']
  if (items.length === 0) return [...lines, 'Not measured yet.', '']
  const patch = ctx.patches[suspect.id]
  lines.push(`**In plain words:** ${plainWords(items.at(-1).finding, measuresOf(items))}`, '', causeLine(items), '', ...causeChangeLines(items), ...circumstanceLines(suspect, items))
  lines.push(...measureLines(items), ...cleanRunLines(items, patch), ...sharedRecordLines(items))
  const example = exampleLine(items)
  if (example) lines.push(example, '')
  if (patch) lines.push(...patchLines(store, patch), '')
  lines.push(...pullRequestLines(ctx.publications[suspect.id]))
  const gate = ctx.gate?.patches?.[suspect.id]
  if (gate) lines.push(`Gate decision: **${gate.disposition}** (${gate.why ?? `quality gate ${ctx.gate.gate.status}`}).`, '')
  return lines
}

function needsYou(ctx, suspect) {
  const item = findings(ctx.store, ctx.state, suspect.id).at(-1)
  if (!item) return null
  const patch = ctx.patches[suspect.id]
  const fixer = latestRoleResult(ctx.store, ctx.state, 'fixer', suspect.id)
  const decision = ctx.gate?.patches?.[suspect.id]
  const disposition = decision?.disposition
  const published = publicationNeed(suspect, ctx.publications[suspect.id], decision)
  if (published) return published
  if (disposition === 'ready-for-review') return `${suspect.file}: review \`patches/${patch.id}.diff\` and apply it yourself if you agree.`
  if (disposition === 'held') return `${suspect.file}: the patch is verified but held, because ${decision.why ?? `the quality gate is ${ctx.gate.gate.status}`}. ${ctx.gate.gate.reason}`
  if (patch?.status?.status === 'rejected') return `${suspect.file}: the proposed patch was rejected. ${patch.status.reasons.join(' ')}`
  if (item.finding.cause === 'app-bug') return `${suspect.file}: the test is right and the app is wrong. Fix the app's Reject handler (\`demo/server.mjs\`); do not edit the test.`
  if (item.finding.cause === 'inconclusive') return `${suspect.file}: collect more evidence. ${item.finding.reason}`
  return fixer?.reason ? `${suspect.file}: ${fixer.reason}` : null
}

// App bugs first, then tests that fail frequently, then occasionally, then everything else.
function orderedNeeds(ctx) {
  const ranked = SUSPECTS.map(suspect => {
    const items = findings(ctx.store, ctx.state, suspect.id)
    return { text: needsYou(ctx, suspect), rank: attentionRank(items.at(-1)?.finding.cause, measuresOf(items)) }
  })
  return ranked.filter(item => item.text).sort((a, b) => a.rank - b.rank).map(item => item.text)
}

const interruptionLines = interruptions => interruptions.map(item => `The process stopped without notice at ${item.stoppedAt}${item.resumedAt ? ` and resumed at ${item.resumedAt}; that downtime (${formatDuration(item.downtimeMs)}) is not counted as work` : ' and has not resumed yet'}.`)

// Rounds and steps that failed, or that waited for a person. Interruptions are counted apart, by `interruptionLines`.
export function failureLines(store, state) {
  const found = []
  for (const patrol of state.patrols.filter(item => item.status === 'failed')) found.push(`Patrol ${patrol.n} failed: ${patrol.error}`)
  for (const role of ['investigator', 'fixer', 'verifier', 'publisher']) {
    for (const patrol of state.patrols) {
      for (const [id, value] of Object.entries(store.readJson(`patrols/${patrolKey(patrol.n)}/${role}.json`) ?? {})) {
        if (value.status === 'error') found.push(`${role} on ${id}, patrol ${patrol.n}: ${value.error}`)
        if (role === 'fixer' && value.status === 'needs-human') found.push(`Fixer on ${id}, patrol ${patrol.n}: ${value.reason}`)
      }
    }
  }
  return [...new Set(found)]
}

// A sign-in problem that is still open leads "What needs you"; one that was solved is a fact of the shift, with its times.
function signInNeeds(signIn) {
  if (!signIn || signIn.solvedAt) return []
  return [`Tirion cannot be used until its model sign-in is fixed (since ${signIn.since}). ${signIn.reason} Step: ${signIn.step} Until then no repair can be made; every round tries again by itself.`]
}

const solvedSignInLines = signIn => (signIn?.solvedAt ? [`${signIn.reason} It began at ${signIn.since} and was solved at ${signIn.solvedAt}.`] : [])

const problems = ctx => [...new Set([...interruptionLines(ctx.time.interruptions), ...failureLines(ctx.store, ctx.state), ...solvedSignInLines(ctx.signIn)])]

function gateLine(gate) {
  if (!gate) return 'Quality gate: not read yet.'
  const issues = gate.gate.openIssues ? ` Open issues: ${gate.gate.openIssues.total}.` : ''
  return `Quality gate: **${gate.gate.status}**. ${gate.gate.reason}${issues}`
}

// Reconnects after a dropped model connection, counted over every finished Tirion call.
function tirionReconnects(store) {
  const results = store.list('tirion').filter(name => name.endsWith('.result.json')).map(name => store.readJson(`tirion/${name}`))
  return { calls: results.length, reconnects: results.reduce((total, result) => total + (result?.reconnects ?? 0), 0) }
}

function resumeLine(state) {
  const resumed = state.sessions.findLast(session => session.resumed)?.resumed
  if (!resumed) return []
  return [`- Last resume: reused ${plural(resumed.reusedRoles.length, 'finished role')} and ${plural(resumed.reusedSteps, 'finished step')}; ${resumed.continuedAt ? `continued at step ${resumed.continuedAt}` : 'there was no step left to continue'}.`]
}

function timeLines(state, time, store) {
  const done = state.patrols.filter(patrol => patrol.endedAt).length
  const tirion = tirionReconnects(store)
  return [
    `- Status: ${state.status}. Patrols finished: ${done}${state.config.maxPatrols ? ` of ${state.config.maxPatrols}` : ''}.`,
    `- Unattended work: ${formatDuration(time.activeMs)} of a ${formatDuration(state.config.durationMs)} shift, in ${plural(time.sessions, 'session')} (longest ${formatDuration(time.longestMs)}). Nobody was asked for input.`,
    `- Wall clock since the first start: ${formatDuration(time.wallMs)}. Downtime, not counted as work: ${formatDuration(time.downtimeMs)} across ${plural(time.interruptions.length, 'interruption')}.`,
    `- Finished steps reused after a restart instead of repeated: ${state.reusedSteps}.`,
    ...resumeLine(state),
    `- Tirion reconnects after a dropped connection: ${tirion.reconnects} in ${plural(tirion.calls, 'finished Tirion call')}. A reconnect continues the same session and counts as one call.`
  ]
}

function loadContext(store, state, now) {
  const patches = Object.fromEntries(SUSPECTS.map(suspect => [suspect.id, latestPatch({ store }, suspect.id)]))
  const lastPatrol = state.patrols.findLast(patrol => store.has(`patrols/${patrolKey(patrol.n)}/gatekeeper.json`))
  const gate = lastPatrol ? store.readJson(`patrols/${patrolKey(lastPatrol.n)}/gatekeeper.json`) : null
  return { store, state, patches, gate, signIn: readSignIn(store), publications: publicationsBySuspect(store), time: summarizeTime(state, now) }
}

function headline(ctx) {
  const dispositions = Object.values(ctx.gate?.patches ?? {})
  const verified = Object.values(ctx.patches).filter(patch => patch?.status?.status === 'verified').length
  const ready = dispositions.filter(item => item.disposition === 'ready-for-review').length
  const proposed = `Tirion has proposed ${plural(Object.values(ctx.patches).filter(Boolean).length, 'patch')}; ${verified} passed verification`
  const opened = Object.values(ctx.publications).filter(item => item.published.pullRequest).length
  if (opened === 0) return `${proposed} and ${ready} cleared the quality gate and wait for your review. Nothing was merged, pushed or published.`
  return `${proposed}, ${plural(opened, 'draft pull request')} ${opened === 1 ? 'is' : 'are'} open and ${ready} passed SonarQube and wait for your review. Nothing was merged.`
}

// The opening line, chosen by fixed rules from what this shift really did (see morning-greeting.mjs).
function greetingFor(ctx) {
  const { state, store } = ctx
  return morningGreeting({
    status: state.status,
    roundsFinished: state.patrols.filter(patrol => patrol.endedAt).length,
    appBugs: SUSPECTS.filter(suspect => findings(store, state, suspect.id).at(-1)?.finding.cause === 'app-bug').length,
    interruptions: ctx.time.interruptions,
    failures: failureLines(store, state).length
  })
}

export function renderReport(store, state, now = Date.now()) {
  const ctx = loadContext(store, state, now)
  const needs = [...signInNeeds(ctx.signIn), ...orderedNeeds(ctx)]
  const trouble = problems(ctx)
  return [
    `# Morning report: shift ${state.id}`,
    '',
    greetingFor(ctx),
    '',
    state.patrols.length === 0 ? 'No patrol has finished yet.' : headline(ctx),
    '',
    '## What needs you',
    ...(needs.length > 0 ? needs.map((line, index) => `${index + 1}. ${line}`) : ['Nothing yet.']),
    '',
    'The sample tests in `sample/` contain faults that were placed there on purpose, so that TESTY has something real to find.',
    '',
    '## Time',
    ...timeLines(state, ctx.time, store),
    '',
    '## Pull requests',
    ...publishingLines(store),
    '',
    '## What each test did',
    '',
    ...SUSPECTS.flatMap(suspect => suspectSection(ctx, suspect)),
    '## Quality gate',
    gateLine(ctx.gate),
    '',
    '## What went wrong',
    ...(trouble.length > 0 ? trouble.map(line => `- ${line}`) : ['- Nothing failed so far.']),
    ''
  ].join('\n')
}

export function writeReport(store, state, now = Date.now()) {
  store.writeText('morning-report.md', renderReport(store, state, now))
}
