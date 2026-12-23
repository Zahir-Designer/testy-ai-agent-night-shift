import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { sonarFollowUp } from '../publication.mjs'
import { fixerRules } from '../rules.mjs'
import { REPAIRABLE_CAUSES, SUSPECTS } from '../suspects.mjs'
import { applyPatch, prepareWorkspace, createPatch } from '../workspace.mjs'
import { RECONNECT_DEFAULTS } from '../tirion.mjs'
import { signInProblem } from '../tirion-sign-in.mjs'
import { guarded, latestPatch, patrolKey } from './common.mjs'

const ROLE = 'Fixer'
const MAX_BACKOFF_EXPONENT = 5
const NEXT_STEP = {
  'app-bug': 'The test is right and the app is wrong. Fix the app; do not edit the test.',
  inconclusive: 'Collect more evidence before changing anything.'
}

// ---- the record of Tirion calls: one "started" and one "result" file per call ----

function tirionCalls(ctx) {
  return ctx.store.list('tirion').filter(name => name.endsWith('.started.json')).map(name => {
    const key = name.replace('.started.json', '')
    return { ...ctx.store.readJson(`tirion/${name}`), key, result: ctx.store.readJson(`tirion/${key}.result.json`) }
  })
}

// A call that failed because the model sign-in is missing says nothing about the repair or about Tirion's health:
// it neither uses up the shift's limit of calls nor starts a backoff. The next round simply tries again.
const countedCalls = calls => calls.filter(call => !call.result?.signIn)

// A call is held back by a spent budget or by backoff after consecutive failures.
// Backoff doubles with each failure: after one failure skip one patrol, after two skip two, then four.
function holdReason(ctx, calls) {
  if (calls.length >= ctx.config.maxTirionCalls) return `the limit of ${ctx.config.maxTirionCalls} Tirion calls for this shift is used up`
  if (ctx.tirionHold) return 'a Tirion call already failed in this patrol'
  const finished = calls.filter(call => call.result)
  const trailing = finished.slice(finished.findLastIndex(call => call.result.status === 'succeeded') + 1)
  const lastFailure = trailing.at(-1)
  if (lastFailure && ctx.patrol - lastFailure.patrol <= 2 ** Math.min(trailing.length - 1, MAX_BACKOFF_EXPONENT)) {
    return `backing off after ${trailing.length} failed Tirion call${trailing.length === 1 ? '' : 's'}`
  }
  return null
}

export function buildTask(ctx, suspect, finding, previous) {
  const evidence = JSON.stringify({ cause: finding.cause, counts: finding.counts, failures: finding.failures }, null, 1).slice(0, 4000)
  return [
    `Repair one flaky Playwright test. Test file: ${suspect.file}`,
    'You are in an isolated copy of the sample suite. Edit only that one file.',
    'Do not run the tests or any command that runs them: an independent Verifier runs them after you finish.',
    `Diagnosis from observed evidence: ${finding.cause}. ${finding.reason}`,
    'Do not use git. The rules below come from TESTY_RULES.md and are checked by a program after you finish.',
    fixerRules(ctx.repoRoot),
    ...(previous ? [`A previous patch was rejected: ${previous}`] : []),
    `Evidence (claim IDs, action order, counts):\n${evidence}`
  ].join('\n')
}

async function savePatch(ctx, call, suspect, dir) {
  const id = call.key
  const diff = ctx.store.readText(`patches/${id}.diff`) ?? await createPatch(dir)
  if (!diff.trim()) return null
  ctx.store.writeText(`patches/${id}.diff`, diff)
  ctx.store.writeJson(`patches/${id}.json`, { id, suspect: suspect.id, patrol: ctx.patrol, createdAt: new Date().toISOString(), file: `sample/${suspect.file}` })
  return id
}

// The copy Tirion edits. A follow-up repair starts from the patch the pull request already holds, so it adds to it.
async function openWorkspace(ctx, dir, call) {
  const { suiteDir } = await prepareWorkspace(ctx.repoRoot, dir)
  if (call.basePatchId) await applyPatch(dir, ctx.store.readText(`patches/${call.basePatchId}.diff`))
  return suiteDir
}

// A session saved before a restart is continued in the copy Tirion was already editing, never in a fresh one.
function savedSession(ctx, call, dir) {
  const saved = ctx.store.readJson(`tirion/${call.key}.session.json`)
  return saved && existsSync(join(dir, 'patched', 'sample')) ? saved : null
}

function reconnectNote({ attempt, session, waitMs, afterRestart }) {
  const limit = RECONNECT_DEFAULTS.maxAttempts
  if (afterRestart) return `Continuing Tirion session ${session} after a restart (reconnect ${attempt} of ${limit})`
  return `Tirion lost its connection; reconnecting to session ${session} (reconnect ${attempt} of ${limit}) after ${Math.round(waitMs / 1000)}s`
}

async function askTirion(ctx, suspect, finding, call, dir) {
  const resume = savedSession(ctx, call, dir)
  const suiteDir = resume ? join(dir, 'patched', 'sample') : await openWorkspace(ctx, dir, call)
  const limitSeconds = Math.round(ctx.config.tirionTimeoutMs / 1000)
  ctx.log(ROLE, resume ? `Resuming Tirion session ${resume.session} for ${suspect.file} (call ${call.key}, limit ${limitSeconds}s)` : `Handing ${suspect.file} to Tirion (call ${call.key}, limit ${limitSeconds}s)`)
  const outcome = await ctx.deps.runTirion({
    settings: ctx.deps.tirionSettings, task: buildTask(ctx, suspect, finding, call.previous), cwd: suiteDir, timeoutMs: ctx.config.tirionTimeoutMs, signal: ctx.signal,
    resume, reconnect: { waitMs: ctx.config.tirionReconnectWaitMs ?? RECONNECT_DEFAULTS.waitMs },
    // Saved the moment it is known, so a restart continues this session instead of starting over.
    onSession: info => ctx.store.writeJson(`tirion/${call.key}.session.json`, { ...info, savedAt: new Date().toISOString() }),
    onReconnect: info => ctx.log(ROLE, reconnectNote(info))
  })
  const problem = signInProblem(outcome)
  return { ...outcome, finishedAt: new Date().toISOString(), ...(problem && { signIn: problem }) }
}

const WAITING_FOR_SIGN_IN = { status: 'waiting', reason: 'The repair is waiting for the Tirion sign-in (see the first item above); it is tried again next round.' }

// The plain reason and the step go to the log and the report; the repair waits and is tried again in the next round.
function waitForSignIn(ctx, problem) {
  ctx.signIn.found({ ...problem, patrol: ctx.patrol })
  ctx.log(ROLE, `Tirion is not signed in. ${problem.reason} Step: ${problem.step} The half-finished edit is discarded; this repair is tried again next round, and the call does not count against the limit.`)
  return WAITING_FOR_SIGN_IN
}

async function callTirion(ctx, suspect, finding, call) {
  const dir = join(ctx.workDir, call.key)
  let result = ctx.store.readJson(`tirion/${call.key}.result.json`)
  const isNew = !result
  if (result) ctx.noteReused?.(`tirion/${call.key}.result`)
  else {
    ctx.noteStarted?.(`tirion/${call.key}`)
    result = await askTirion(ctx, suspect, finding, call, dir)
    ctx.store.writeJson(`tirion/${call.key}.result.json`, result)
  }
  if (result.signIn) return waitForSignIn(ctx, result.signIn)
  if (isNew && result.status === 'succeeded') ctx.signIn.answering(ROLE)
  if (result.status !== 'succeeded') {
    ctx.tirionHold = true
    const how = result.timedOut ? 'timed out' : `exit ${result.exitCode}`
    ctx.log(ROLE, `Tirion failed (${how}${result.reconnects ? `, after ${result.reconnects} reconnects` : ''}). The half-finished edit is discarded. Marked needs-human.`)
    return { status: 'needs-human', reason: `Tirion did not finish the repair (${result.timedOut ? 'timed out' : `exit code ${result.exitCode}`}).` }
  }
  const patchId = await savePatch(ctx, call, suspect, dir)
  if (!patchId) return { status: 'needs-human', reason: 'Tirion finished without changing the test.' }
  ctx.log(ROLE, `Tirion proposed patch ${patchId}`)
  return { status: 'patched', patchId }
}

// A call that started but never finished its fixer step is resumed under the same key.
function nextCall(ctx, suspect, calls, { previous, basePatchId }) {
  const open = calls.find(call => call.suspect === suspect.id && call.patrol === ctx.patrol)
  if (open) return open
  const key = `c${String(calls.length + 1).padStart(4, '0')}-${suspect.id}`
  const started = { suspect: suspect.id, patrol: ctx.patrol, startedAt: new Date().toISOString(), previous, basePatchId }
  ctx.store.writeJson(`tirion/${key}.started.json`, started)
  return { ...started, key }
}

// What the next Tirion call must know: why the last attempt was turned down, and which published patch to build on.
// SonarQube failing the pull request is a reason to try again; a verified patch that nothing failed is reused.
function nextAttempt(patch, followUp) {
  const verified = patch?.status?.status === 'verified'
  const buildOnPublished = Boolean(followUp) && (patch.id === followUp.patchId || patch.status?.status === 'rejected')
  if (verified && !buildOnPublished) return null
  const previous = [buildOnPublished ? followUp.text : '', patch?.status?.reasons?.join('; ')].filter(Boolean).join('\n')
  return { previous: previous || undefined, basePatchId: buildOnPublished ? followUp.patchId : undefined }
}

async function fixSuspect(ctx, suspect, finding) {
  if (!REPAIRABLE_CAUSES.includes(finding.cause)) return { status: 'not-repaired', cause: finding.cause, reason: NEXT_STEP[finding.cause] }
  const patch = latestPatch(ctx, suspect.id)
  const attempt = nextAttempt(patch, sonarFollowUp(ctx, suspect))
  if (!attempt) return { status: 'reused', patchId: patch.id, reason: 'A verified patch exists, so Tirion was not called again.' }
  if (!ctx.deps.tirionSettings) return { status: 'needs-human', reason: 'Tirion is not configured (TESTY_TIRION_BIN is not set), so no repair was attempted.' }
  const calls = tirionCalls(ctx)
  const resumable = calls.some(call => call.suspect === suspect.id && call.patrol === ctx.patrol)
  if (!resumable && ctx.signIn.blocks(ctx.patrol)) return WAITING_FOR_SIGN_IN
  const hold = resumable ? null : holdReason(ctx, countedCalls(calls))
  if (hold) return { status: 'waiting', reason: `No Tirion call this patrol: ${hold}.` }
  return callTirion(ctx, suspect, finding, nextCall(ctx, suspect, calls, attempt))
}

// For shared-data and early-check only, hands the edit to Tirion in an isolated copy and saves the diff.
export async function repair(ctx) {
  const results = {}
  for (const suspect of SUSPECTS) {
    const finding = ctx.ledger.get(`${patrolKey(ctx.patrol)}/investigator/${suspect.id}`)?.value
    if (!finding?.cause) {
      results[suspect.id] = { status: 'not-repaired', reason: 'The Investigator produced no finding.' }
      continue
    }
    results[suspect.id] = await guarded(ctx, ROLE, `${patrolKey(ctx.patrol)}/fixer/${suspect.id}`, () => fixSuspect(ctx, suspect, finding))
  }
  ctx.store.writeJson(`patrols/${patrolKey(ctx.patrol)}/fixer.json`, results)
  return Object.fromEntries(Object.entries(results).map(([id, result]) => [id, result.status]))
}
