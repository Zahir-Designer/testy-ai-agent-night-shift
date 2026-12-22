import { causeChange, describeCauseChange } from '../cause-history.mjs'
import { classify } from '../classify.mjs'
import { appFixtureHash } from '../fingerprint.mjs'
import { wholeFileRuns } from '../measures.mjs'
import { failingSeeds } from '../proof-seeds.mjs'
import { slug } from '../store.mjs'
import { SUSPECTS } from '../suspects.mjs'
import { guarded, patrolKey, seedFor } from './common.mjs'

const ROLE = 'Investigator'
const SAMPLE_FAILURES = 3

// Each test alone, and (when a file holds several tests) the whole file together.
function units(suspect) {
  return [
    ...suspect.tests.map(test => ({ setup: 'alone', test })),
    ...(suspect.tests.length > 1 ? [{ setup: 'together', test: null }] : [])
  ]
}

async function attempt(ctx, suspect, unit, repetition, seed) {
  const key = `${patrolKey(ctx.patrol)}/investigator/${suspect.id}/${unit.setup}-${slug(unit.test ?? 'all')}/r${repetition}`
  return guarded(ctx, ROLE, key, async () => {
    const rows = await ctx.deps.runPlaywright({ cwd: ctx.sampleDir, file: suspect.file, test: unit.test, seed, signal: ctx.signal })
    const passed = rows.filter(row => row.status === 'passed').length
    ctx.log(ROLE, `${suspect.id} ${unit.setup}${unit.test ? ` "${unit.test}"` : ''} seed ${seed}: ${passed}/${rows.length} passed`)
    return { status: 'ok', rows: rows.map(row => ({ ...row, suspect: suspect.id, setup: unit.setup, repetition, seed, patrol: ctx.patrol })) }
  })
}

function sampleOf(rows) {
  return rows.filter(row => row.status !== 'passed').slice(0, SAMPLE_FAILURES)
    .map(({ test, setup, seed, repetition, line, startedAt, finishedAt, claimIds, actions, error, markers }) => ({ test, setup, seed, repetition, line, startedAt, finishedAt, claimIds, actions, error, markers }))
}

const sorted = values => values.filter(Boolean).sort()

// When it was tested and under what conditions (rule book section 6), taken from the recorded runs.
function circumstances(ctx, rows, seeds) {
  const starts = sorted(rows.map(row => row.startedAt))
  const finishes = sorted(rows.map(row => row.finishedAt))
  const lines = [...new Set(rows.filter(row => row.status !== 'passed' && row.line).map(row => row.line))].sort((a, b) => a - b)
  return {
    round: ctx.patrol,
    startedAt: starts[0] ?? null,
    finishedAt: finishes.at(-1) ?? null,
    failingLines: lines,
    conditions: {
      appFixture: appFixtureHash(ctx.repoRoot),
      browser: sorted(rows.map(row => row.browser))[0] ?? 'unknown',
      seeds: `${seeds[0]}-${seeds.at(-1)}`,
      appVariant: 'as set by the test file (the Investigator forces none)',
      runner: 'one worker, no retries, a fresh app and fresh data for every attempt'
    }
  }
}

// The most recent earlier round that reached a cause for this suspect.
function previousFinding(ctx, suspect) {
  for (let round = ctx.patrol - 1; round >= 1; round--) {
    const finding = ctx.ledger.get(`${patrolKey(round)}/investigator/${suspect.id}`)?.value
    if (finding?.cause) return finding
  }
  return null
}

async function investigateSuspect(ctx, suspect) {
  const rows = []
  let errors = 0
  const seeds = []
  for (let repetition = 1; repetition <= ctx.config.repetitions; repetition++) {
    const seed = seedFor(ctx.patrol, repetition, ctx.config.repetitions)
    seeds.push(seed)
    for (const unit of units(suspect)) {
      const result = await attempt(ctx, suspect, unit, repetition, seed)
      if (result.status === 'ok') rows.push(...result.rows)
      else errors++
    }
  }
  const finding = {
    ...classify(rows), seeds, errors, attempts: rows.length, ...circumstances(ctx, rows, seeds), failures: sampleOf(rows),
    failedSeeds: failingSeeds(rows),
    cleanRuns: wholeFileRuns(rows, suspect.tests.length)
  }
  const change = causeChange(previousFinding(ctx, suspect), finding)
  if (change) {
    finding.causeChange = change
    ctx.log(ROLE, `${suspect.id}: ${describeCauseChange(change, finding.round)}`)
  }
  ctx.log(ROLE, `${suspect.id}: ${finding.cause}. ${finding.reason}`)
  return finding
}

// Runs every suspect alone and together, repeatedly, and classifies from what was observed.
export async function investigate(ctx) {
  const findings = {}
  for (const suspect of SUSPECTS) {
    findings[suspect.id] = await guarded(ctx, ROLE, `${patrolKey(ctx.patrol)}/investigator/${suspect.id}`, () => investigateSuspect(ctx, suspect))
  }
  ctx.store.writeJson(`patrols/${patrolKey(ctx.patrol)}/investigator.json`, findings)
  return Object.fromEntries(Object.entries(findings).map(([id, finding]) => [id, finding.cause ?? 'error']))
}
