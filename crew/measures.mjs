// How often a test fails and how often a whole file runs clean. Pure counting over recorded
// attempts (rule book sections 6 and 12): no file, clock or process is touched here.

// A test is `frequent` when it fails in at least this share of attempts (rule book section 12).
export const FREQUENT_FROM_PERCENT = 10

export const percentOf = (part, whole) => (whole === 0 ? null : Math.round((part * 1000) / whole) / 10)

// `every time` is its own label: a test that always fails is broken, not flaky.
export function labelFor({ attempts, failed }) {
  if (attempts === 0) return 'not measured'
  if (failed === 0) return 'none seen'
  if (failed === attempts) return 'every time'
  return failed * 100 >= attempts * FREQUENT_FROM_PERCENT ? 'frequent' : 'occasional'
}

// One test in one setup (alone or together): the counts, the pass rate and the label, never one without the others.
export function measure({ setup, test, attempts, passed, failed }) {
  return { setup, test, attempts, passed, failed, passPercent: percentOf(passed, attempts), label: labelFor({ attempts, failed }) }
}

const keyOf = row => `${row.setup}|${row.test}`

// Adds up the counts of every completed round, so the label rests on all attempts of the shift.
export function combineRounds(countsPerRound) {
  const totals = new Map()
  for (const row of countsPerRound.flat()) {
    const sofar = totals.get(keyOf(row)) ?? { setup: row.setup, test: row.test, attempts: 0, passed: 0, failed: 0 }
    totals.set(keyOf(row), { ...sofar, attempts: sofar.attempts + row.attempts, passed: sofar.passed + row.passed, failed: sofar.failed + row.failed })
  }
  return [...totals.values()].map(measure)
}

// A whole-file run is one Playwright run of every test in the file: the "together" setup, or the
// only test when a file holds one. It is clean when every test in it passed.
export function wholeFileRuns(rows, testsInFile) {
  const runs = new Map()
  for (const row of rows.filter(item => item.setup === 'together' || testsInFile === 1)) {
    const key = `${row.patrol}|${row.repetition}`
    runs.set(key, [...(runs.get(key) ?? []), row])
  }
  return [...runs.values()].map(group => ({ round: group[0].patrol, seed: group[0].seed, clean: group.every(row => row.status === 'passed') }))
}

// The share of whole-file runs in which every test passed. `percent` is null when nothing was run.
export function cleanRunChance(runs) {
  const clean = runs.filter(run => run.clean).length
  return { runs: runs.length, clean, percent: percentOf(clean, runs.length) }
}

const SEVERITY = { 'every time': 3, frequent: 3, occasional: 2, 'none seen': 1, 'not measured': 0 }

// Lower numbers come first in "What needs you": app bugs, then frequent, then occasional, then the rest.
export function attentionRank(cause, measured) {
  if (cause === 'app-bug') return 0
  const worst = Math.max(0, ...measured.map(row => SEVERITY[row.label]))
  if (worst === 3) return 1
  return worst === 2 ? 2 : 3
}
