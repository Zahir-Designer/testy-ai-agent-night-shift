import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { reviewPatch } from '../patch-review.mjs'
import { DEFAULT_PROOF_RUNS, proofSeeds } from '../proof-seeds.mjs'
import { SUSPECTS } from '../suspects.mjs'
import { applyPatch, prepareWorkspace } from '../workspace.mjs'
import { guarded, latestPatch, patrolKey, seedFor } from './common.mjs'

const ROLE = 'Verifier'
const BROKEN_RUNS = 3
const BROKEN_VARIANT = 'broken-reject'

const rejectFailed = rows => rows.some(row => row.status !== 'passed' && /reject/i.test(row.test))

async function repeat(ctx, patch, kind, seeds, options, judge) {
  const runs = []
  for (const [index, seed] of seeds.entries()) {
    const key = `${patrolKey(ctx.patrol)}/verifier/${patch.id}/${kind}-${index + 1}`
    runs.push(await ctx.ledger.run(key, async () => {
      const rows = await ctx.deps.runPlaywright({ ...options, seed, signal: ctx.signal })
      return { seed, ok: judge(rows), tests: rows.map(row => `${row.test}: ${row.status}`) }
    }))
  }
  return runs
}

// The same file and whole-file run the Investigator used, on every seed where it saw a failure,
// then its other seeds, then new ones. Older shifts saved no `proofRuns`, so they get the default.
function conditionSeeds(ctx, suspect) {
  const finding = ctx.ledger.get(`${patrolKey(ctx.patrol)}/investigator/${suspect.id}`)?.value
  const investigated = finding?.seeds ?? Array.from({ length: ctx.config.repetitions }, (_, index) => seedFor(ctx.patrol, index + 1, ctx.config.repetitions))
  const failed = finding?.failedSeeds ?? [...new Set((finding?.failures ?? []).map(failure => failure.seed))]
  return proofSeeds({ failed, investigated, total: ctx.config.proofRuns ?? DEFAULT_PROOF_RUNS, patrol: ctx.patrol })
}

async function verifyPatch(ctx, suspect, patch) {
  const diff = ctx.store.readText(`patches/${patch.id}.diff`)
  const dir = join(ctx.workDir, `verify-${suspect.id}`)
  const { suiteDir } = await prepareWorkspace(ctx.repoRoot, dir)
  await applyPatch(dir, diff)
  const read = side => readFile(join(dir, side, 'sample', suspect.file), 'utf8')
  const review = reviewPatch({ diff, suspectPath: `sample/${suspect.file}`, original: await read('pristine'), patched: await read('patched') })
  if (!review.ok) return { patchId: patch.id, status: 'rejected', reasons: review.violations }
  const seeds = conditionSeeds(ctx, suspect)
  const options = { cwd: suiteDir, file: suspect.file }
  const fixed = await repeat(ctx, patch, 'fixed', seeds, options, rows => rows.length > 0 && rows.every(row => row.status === 'passed'))
  const broken = await repeat(ctx, patch, 'broken', seeds.slice(0, BROKEN_RUNS), { ...options, variant: BROKEN_VARIANT }, rejectFailed)
  const reasons = [
    ...(fixed.every(run => run.ok) ? [] : [`The patched test failed in ${fixed.filter(run => !run.ok).length} of ${fixed.length} repeated runs.`]),
    ...(broken.every(run => run.ok) ? [] : [`The patched test did not catch the broken Reject app in ${broken.filter(run => !run.ok).length} of ${broken.length} runs.`])
  ]
  return {
    patchId: patch.id,
    status: reasons.length === 0 ? 'verified' : 'rejected',
    reasons,
    proofSeeds: seeds,
    fixed: { passed: fixed.filter(run => run.ok).length, total: fixed.length },
    broken: { caught: broken.filter(run => run.ok).length, total: broken.length }
  }
}

// Independent of the Fixer: it trusts nothing but the saved diff and fresh runs of it.
export async function verify(ctx) {
  const results = {}
  for (const suspect of SUSPECTS) {
    const patch = latestPatch(ctx, suspect.id)
    if (!patch) continue
    const result = await guarded(ctx, ROLE, `${patrolKey(ctx.patrol)}/verifier/${suspect.id}`, async () => {
      const verdict = await verifyPatch(ctx, suspect, patch)
      ctx.store.writeJson(`patches/${patch.id}.status.json`, { ...verdict, patrol: ctx.patrol, checkedAt: new Date().toISOString() })
      ctx.log(ROLE, `${patch.id}: ${verdict.status}${verdict.reasons?.length ? ` (${verdict.reasons.join(' ')})` : ''}`)
      return verdict
    })
    results[suspect.id] = result
  }
  ctx.store.writeJson(`patrols/${patrolKey(ctx.patrol)}/verifier.json`, results)
  return Object.fromEntries(Object.entries(results).map(([id, result]) => [id, result.status]))
}
