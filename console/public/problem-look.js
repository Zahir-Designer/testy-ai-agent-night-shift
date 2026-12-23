// What a problem of a shift is called on the screen, in a summary and in a shared file. Only a verified repair is called
// repaired; a test that was never measured says so. The state kinds are the ones state.js draws.

export const ANSWER_LABEL = { correct: 'Correct', 'false-alarm': 'False alarm', later: 'Look later' }

const CAUSE_TITLE = {
  'shared-data': 'The tests shared data',
  'early-check': 'The test checked too early',
  'app-bug': 'The app is broken',
  inconclusive: 'TESTY is not sure'
}

const PATCH_LOOK = {
  verified: ['Repaired and proved', 'good'],
  rejected: ['Repair rejected', 'bad'],
  'not-verified': ['Repair not proved yet', 'warn']
}

export const problemTitle = problem => CAUSE_TITLE[problem.cause] ?? 'TESTY found a problem'

const hasFailure = problem => problem.cause !== 'inconclusive' || (problem.counts ?? []).some(row => row.failed > 0)

export const isAppBug = problem => problem.measured === true && problem.cause === 'app-bug'

export const isRepaired = problem => problem.measured === true && !isAppBug(problem) && hasFailure(problem) && problem.patch?.verdict === 'verified'

// [the words, the state kind]
export function problemLook(problem) {
  if (!problem.measured) return ['Not measured yet', 'idle']
  if (isAppBug(problem)) return ['App bug', 'bug']
  if (!hasFailure(problem)) return ['No failure seen', 'good']
  if (problem.patch) return PATCH_LOOK[problem.patch.verdict] ?? ['Repair not proved yet', 'warn']
  return problem.cause === 'inconclusive' ? ['Not sure', 'unsure'] : ['Not repaired yet', 'warn']
}

export function countsOf(problems) {
  return {
    repaired: problems.filter(isRepaired).length,
    appBugs: problems.filter(isAppBug).length,
    merged: problems.filter(problem => problem.pullRequest?.state === 'MERGED').length
  }
}

// Before the repair: every attempt of every test. Null when nothing was measured.
export function beforeCounts(problem) {
  const rows = problem.counts ?? []
  const total = rows.reduce((sum, row) => sum + row.attempts, 0)
  return total > 0 ? { passed: rows.reduce((sum, row) => sum + row.passed, 0), total } : null
}
