import { join } from 'node:path'
import { fixerRules } from '../rules.mjs'
import { REPAIRABLE_CAUSES, SUSPECTS } from '../suspects.mjs'
import { prepareWorkspace, createPatch } from '../workspace.mjs'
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

async function callTirion(ctx, suspect, finding, call) {
  const dir = join(ctx.workDir, call.key)
  const settings = ctx.deps.tirionSettings
  let result = ctx.store.readJson(`tirion/${call.key}.result.json`)
  if (!result) {
    const { suiteDir } = await prepareWorkspace(ctx.repoRoot, dir)
    ctx.log(ROLE, `Handing ${suspect.file} to Tirion (call ${call.key}, limit ${Math.round(ctx.config.tirionTimeoutMs / 1000)}s)`)
    result = { ...await ctx.deps.runTirion({ settings, task: buildTask(ctx, suspect, finding, call.previous), cwd: suiteDir, timeoutMs: ctx.config.tirionTimeoutMs, signal: ctx.signal }), finishedAt: new Date().toISOString() }
    ctx.store.writeJson(`tirion/${call.key}.result.json`, result)
  }
  if (result.status !== 'succeeded') {
    ctx.tirionHold = true
    ctx.log(ROLE, `Tirion failed (${result.timedOut ? 'timed out' : `exit ${result.exitCode}`}). Marked needs-human.`)
    return { status: 'needs-human', reason: `Tirion did not finish the repair (${result.timedOut ? 'timed out' : `exit code ${result.exitCode}`}).` }
  }
  const patchId = await savePatch(ctx, call, suspect, dir)
  if (!patchId) return { status: 'needs-human', reason: 'Tirion finished without changing the test.' }
  ctx.log(ROLE, `Tirion proposed patch ${patchId}`)
  return { status: 'patched', patchId }
}

// A call that started but never finished its fixer step is resumed under the same key.
function nextCall(ctx, suspect, calls, previous) {
  const open = calls.find(call => call.suspect === suspect.id && call.patrol === ctx.patrol)
  if (open) return open
  const key = `c${String(calls.length + 1).padStart(4, '0')}-${suspect.id}`
  const started = { suspect: suspect.id, patrol: ctx.patrol, startedAt: new Date().toISOString(), previous }
  ctx.store.writeJson(`tirion/${key}.started.json`, started)
  return { ...started, key }
}

async function fixSuspect(ctx, suspect, finding) {
  if (!REPAIRABLE_CAUSES.includes(finding.cause)) return { status: 'not-repaired', cause: finding.cause, reason: NEXT_STEP[finding.cause] }
  const patch = latestPatch(ctx, suspect.id)
  if (patch?.status?.status === 'verified') return { status: 'reused', patchId: patch.id, reason: 'A verified patch exists, so Tirion was not called again.' }
  if (!ctx.deps.tirionSettings) return { status: 'needs-human', reason: 'Tirion is not configured (TESTY_TIRION_BIN is not set), so no repair was attempted.' }
  const calls = tirionCalls(ctx)
  const resumable = calls.some(call => call.suspect === suspect.id && call.patrol === ctx.patrol)
  const hold = resumable ? null : holdReason(ctx, calls)
  if (hold) return { status: 'waiting', reason: `No Tirion call this patrol: ${hold}.` }
  const rejection = patch?.status?.reasons?.join('; ')
  return callTirion(ctx, suspect, finding, nextCall(ctx, suspect, calls, rejection))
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
