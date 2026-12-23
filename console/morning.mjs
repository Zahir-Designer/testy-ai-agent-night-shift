// The morning report as data for the screen: for each problem, what happened with real counts, why, the code before
// and after, the proof, the SonarQube result and the pull request. Everything is read from runs/<shift>/ through the
// crew's own readers; a missing piece stays missing and is shown as missing, never filled in.
import { beforeAfter } from '../crew/diff-view.mjs'
import { findings } from '../crew/findings.mjs'
import { morningGreeting } from '../crew/morning-greeting.mjs'
import { failureLines } from '../crew/report.mjs'
import { cleanRunChance, percentOf } from '../crew/measures.mjs'
import { plainWords } from '../crew/plain-words.mjs'
import { publicationsBySuspect } from '../crew/report-publishing.mjs'
import { measuresOf } from '../crew/report-measures.mjs'
import { latestPatch, patrolKey } from '../crew/roles/common.mjs'
import { SUSPECTS } from '../crew/suspects.mjs'
import { summarizeTime } from '../crew/timeline.mjs'
import { readAnswers } from './answers.mjs'
import { summarize } from './morning-summary.mjs'
import { shiftStatus, shiftTitle } from './shift-state.mjs'
import { bulletItems, generalNeeds, needsByFile, sectionsOf } from './report-sections.mjs'

const SAMPLE_NOTE = 'The sample tests contain faults that were placed there on purpose, so that TESTY has something real to find.'

function linesChanged(diff) {
  const lines = diff.split('\n')
  return { added: lines.filter(line => line.startsWith('+') && !line.startsWith('+++')).length, removed: lines.filter(line => line.startsWith('-') && !line.startsWith('---')).length }
}

function patchOf(store, patch) {
  if (!patch) return null
  const diff = store.readText(`patches/${patch.id}.diff`) ?? ''
  const { status } = patch
  return {
    id: patch.id,
    file: patch.file,
    ...linesChanged(diff),
    ...beforeAfter(diff),
    verdict: status?.status ?? 'not-verified',
    reasons: status?.reasons ?? [],
    fixedRuns: status?.fixed ? { passed: status.fixed.passed, total: status.fixed.total } : null,
    brokenAppCaught: status?.broken ? { caught: status.broken.caught, total: status.broken.total } : null
  }
}

function pullRequestOf(publication) {
  const published = publication?.published
  if (!published) return null
  const { pullRequest } = published
  // A link is only ever made for a real https address.
  const safe = pullRequest && /^https:\/\//.test(pullRequest.url ?? '')
  return { branch: published.branch, pushed: Boolean(published.pushedAt), number: pullRequest?.number ?? null, state: pullRequest?.state ?? null, url: safe ? pullRequest.url : null }
}

function sonarOf(publication, gate) {
  const sonar = publication?.sonar
  if (sonar) return { source: 'pull-request', status: sonar.status, reason: sonar.reason, openIssues: sonar.openIssues?.total ?? null }
  if (!publication && gate?.gate) return { source: 'main', status: gate.gate.status, reason: gate.gate.reason, openIssues: gate.gate.openIssues?.total ?? null }
  return { source: 'pull-request', status: 'unknown', reason: 'No finished SonarQube analysis for the pushed commit has been seen yet.', openIssues: null }
}

function failureExample(items) {
  const failure = items.flatMap(item => item.finding.failures ?? []).find(item => item.claimIds?.length > 0)
  return failure ? { setup: failure.setup, seed: failure.seed, claimIds: failure.claimIds, actions: failure.actions ?? [] } : null
}

function cleanRuns(items, patch) {
  const before = cleanRunChance(items.flatMap(item => item.finding.cleanRuns ?? []))
  const proof = patch?.status?.fixed
  return { before, after: proof ? { runs: proof.total, clean: proof.passed, percent: percentOf(proof.passed, proof.total) } : null }
}

function problemOf(ctx, suspect, needs) {
  const { store, state } = ctx
  const items = findings(store, state, suspect.id)
  const latest = items.at(-1)?.finding
  if (!latest) return { id: suspect.id, file: suspect.file, measured: false, need: needs[suspect.file] ?? null }
  const patch = latestPatch({ store }, suspect.id)
  const publication = ctx.publications[suspect.id]
  return {
    id: suspect.id,
    file: suspect.file,
    measured: true,
    cause: latest.cause,
    plain: plainWords(latest, measuresOf(items)),
    reason: latest.reason,
    lines: [...new Set(items.flatMap(item => item.finding.failingLines ?? []))].sort((a, b) => a - b),
    rounds: items.map(item => item.finding.round ?? item.patrol),
    startedAt: items.map(item => item.finding.startedAt).filter(Boolean).sort()[0] ?? null,
    finishedAt: items.map(item => item.finding.finishedAt).filter(Boolean).sort().at(-1) ?? null,
    browser: latest.conditions?.browser ?? null,
    counts: measuresOf(items),
    cleanRunChance: cleanRuns(items, patch),
    example: failureExample(items),
    patch: patchOf(store, patch),
    pullRequest: pullRequestOf(publication),
    sonar: sonarOf(publication, ctx.gate),
    gate: ctx.gate?.patches?.[suspect.id] ?? null,
    need: needs[suspect.file] ?? null
  }
}

function lastGate(store, state) {
  const last = state.patrols.findLast(patrol => store.has(`patrols/${patrolKey(patrol.n)}/gatekeeper.json`))
  return last ? store.readJson(`patrols/${patrolKey(last.n)}/gatekeeper.json`) : null
}

// Failures and interruptions come first in the screen, so problems are ordered by the crew's own "What needs you" list.
function orderByNeed(problems, needLines) {
  const position = problem => {
    const index = needLines.findIndex(line => line.startsWith(`${problem.file}:`))
    return index === -1 ? needLines.length : index
  }
  return [...problems].sort((a, b) => position(a) - position(b))
}

export function buildMorningReport(entry, now = Date.now()) {
  const { store, state } = entry
  const sections = sectionsOf(store.readText('morning-report.md', ''))
  const files = SUSPECTS.map(suspect => suspect.file)
  const needLines = (sections['What needs you'] ?? []).map(line => line.replace(/^\d+\. /, ''))
  const needs = needsByFile(sections['What needs you'] ?? [], files)
  const ctx = { store, state, publications: publicationsBySuspect(store), gate: lastGate(store, state) }
  const time = summarizeTime(state, now)
  const problems = orderByNeed(SUSPECTS.map(suspect => problemOf(ctx, suspect, needs)), needLines)
  const summary = summarize({ problems, gateStatus: ctx.gate?.gate?.status ?? null, workingMs: time.activeMs, interruptions: time.interruptions.length, failures: failureLines(store, state).length })
  const greeting = morningGreeting({
    status: shiftStatus(entry),
    roundsFinished: state.patrols.filter(patrol => patrol.endedAt).length,
    appBugs: problems.filter(problem => problem.measured && problem.cause === 'app-bug').length,
    interruptions: time.interruptions,
    failures: failureLines(store, state).length
  })
  return {
    id: state.id,
    title: shiftTitle(state.config),
    startedAt: state.createdAt ?? null,
    hasReport: store.has('morning-report.md'),
    answers: readAnswers(store),
    roundsFinished: state.patrols.filter(patrol => patrol.endedAt).length,
    greeting,
    summary,
    sampleNote: SAMPLE_NOTE,
    generalNeeds: generalNeeds(sections['What needs you'] ?? [], files),
    problems,
    wentWrong: bulletItems(sections['What went wrong'] ?? []).filter(text => text !== 'Nothing failed so far.'),
    time: { workingMs: time.activeMs, downtimeMs: time.downtimeMs, sessions: time.sessions, interruptions: time.interruptions.length },
    publishing: (sections['Pull requests'] ?? []).filter(Boolean),
    gate: (sections['Quality gate'] ?? []).filter(Boolean)
  }
}
