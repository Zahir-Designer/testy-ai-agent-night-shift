import { beforeAfter, codeBlock } from './diff-view.mjs'
import { attentionRank } from './measures.mjs'
import { plainWords } from './plain-words.mjs'
import { causeChangeLines, cleanRunLines, measureLines, measuresOf, sharedRecordLines } from './report-measures.mjs'
import { latestPatch, patrolKey } from './roles/common.mjs'
import { SUSPECTS } from './suspects.mjs'
import { formatDuration, summarizeTime } from './timeline.mjs'

const stepValue = (store, key) => store.readJson(`steps/${key}.json`)?.value ?? null
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : (/ch$/.test(word) ? 'es' : 's')}`

// Only completed rounds count: a round cut short by a stop would skew every count and rate.
function findings(store, state, suspectId) {
  return state.patrols.filter(patrol => patrol.endedAt).map(patrol => ({ patrol: patrol.n, finding: stepValue(store, `${patrolKey(patrol.n)}/investigator/${suspectId}`) })).filter(item => item.finding?.cause)
}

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
  lines.push(`**In plain words:** ${plainWords(items.at(-1).finding)}`, '', causeLine(items), '', ...causeChangeLines(items), ...circumstanceLines(suspect, items))
  lines.push(...measureLines(items), ...cleanRunLines(items, patch), ...sharedRecordLines(items))
  const example = exampleLine(items)
  if (example) lines.push(example, '')
  if (patch) lines.push(...patchLines(store, patch), '')
  const gate = ctx.gate?.patches?.[suspect.id]
  if (gate) lines.push(`Gate decision: **${gate.disposition}** (quality gate ${ctx.gate.gate.status}).`, '')
  return lines
}

function needsYou(ctx, suspect) {
  const item = findings(ctx.store, ctx.state, suspect.id).at(-1)
  if (!item) return null
  const patch = ctx.patches[suspect.id]
  const fixer = latestRoleResult(ctx.store, ctx.state, 'fixer', suspect.id)
  const disposition = ctx.gate?.patches?.[suspect.id]?.disposition
  if (disposition === 'ready-for-review') return `${suspect.file}: review \`patches/${patch.id}.diff\` and apply it yourself if you agree.`
  if (disposition === 'held') return `${suspect.file}: the patch is verified but held, because the quality gate is ${ctx.gate.gate.status}. ${ctx.gate.gate.reason}`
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

function problems(ctx) {
  const { store, state } = ctx
  const found = []
  for (const item of ctx.time.interruptions) {
    found.push(`The process stopped without notice at ${item.stoppedAt}${item.resumedAt ? ` and resumed at ${item.resumedAt}; that downtime (${formatDuration(item.downtimeMs)}) is not counted as work` : ' and has not resumed yet'}.`)
  }
  for (const patrol of state.patrols.filter(item => item.status === 'failed')) found.push(`Patrol ${patrol.n} failed: ${patrol.error}`)
  for (const role of ['investigator', 'fixer', 'verifier']) {
    for (const patrol of state.patrols) {
      for (const [id, value] of Object.entries(store.readJson(`patrols/${patrolKey(patrol.n)}/${role}.json`) ?? {})) {
        if (value.status === 'error') found.push(`${role} on ${id}, patrol ${patrol.n}: ${value.error}`)
        if (role === 'fixer' && value.status === 'needs-human') found.push(`Fixer on ${id}, patrol ${patrol.n}: ${value.reason}`)
      }
    }
  }
  return [...new Set(found)]
}

function gateLine(gate) {
  if (!gate) return 'Quality gate: not read yet.'
  const issues = gate.gate.openIssues ? ` Open issues: ${gate.gate.openIssues.total}.` : ''
  return `Quality gate: **${gate.gate.status}**. ${gate.gate.reason}${issues}`
}

function timeLines(state, time) {
  const done = state.patrols.filter(patrol => patrol.endedAt).length
  return [
    `- Status: ${state.status}. Patrols finished: ${done}${state.config.maxPatrols ? ` of ${state.config.maxPatrols}` : ''}.`,
    `- Unattended work: ${formatDuration(time.activeMs)} of a ${formatDuration(state.config.durationMs)} shift, in ${plural(time.sessions, 'session')} (longest ${formatDuration(time.longestMs)}). Nobody was asked for input.`,
    `- Wall clock since the first start: ${formatDuration(time.wallMs)}. Downtime, not counted as work: ${formatDuration(time.downtimeMs)} across ${plural(time.interruptions.length, 'interruption')}.`,
    `- Finished steps reused after a restart instead of repeated: ${state.reusedSteps}.`
  ]
}

function loadContext(store, state, now) {
  const patches = Object.fromEntries(SUSPECTS.map(suspect => [suspect.id, latestPatch({ store }, suspect.id)]))
  const lastPatrol = state.patrols.findLast(patrol => store.has(`patrols/${patrolKey(patrol.n)}/gatekeeper.json`))
  const gate = lastPatrol ? store.readJson(`patrols/${patrolKey(lastPatrol.n)}/gatekeeper.json`) : null
  return { store, state, patches, gate, time: summarizeTime(state, now) }
}

function headline(ctx) {
  const dispositions = Object.values(ctx.gate?.patches ?? {})
  const verified = Object.values(ctx.patches).filter(patch => patch?.status?.status === 'verified').length
  const ready = dispositions.filter(item => item.disposition === 'ready-for-review').length
  return `Tirion has proposed ${plural(Object.values(ctx.patches).filter(Boolean).length, 'patch')}; ${verified} passed verification and ${ready} cleared the quality gate and wait for your review. Nothing was merged, pushed or published.`
}

export function renderReport(store, state, now = Date.now()) {
  const ctx = loadContext(store, state, now)
  const needs = orderedNeeds(ctx)
  const trouble = problems(ctx)
  return [
    `# Morning report: shift ${state.id}`,
    '',
    '## What needs you',
    ...(needs.length > 0 ? needs.map((line, index) => `${index + 1}. ${line}`) : ['Nothing yet.']),
    '',
    state.patrols.length === 0 ? 'No patrol has finished yet.' : headline(ctx),
    '',
    '## Time',
    ...timeLines(state, ctx.time),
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
