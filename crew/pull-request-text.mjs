// The text of a draft pull request, in plain English, in the order a reviewer needs it (rule book sections 6 and 8):
// what failed and how often, why, what changed, the proof, the SonarQube result, and what the developer should do.
import { beforeAfter, codeBlock } from './diff-view.mjs'
import { plainWords } from './plain-words.mjs'
import { cleanRunLines, measureLines, sharedRecordLines } from './report-measures.mjs'

const ON_PURPOSE = 'The sample tests in this repository contain faults that were placed there on purpose, so that TESTY has something real to find. This pull request is a draft written by TESTY with Tirion. Nothing has been merged.'

export const pullRequestTitle = suspect => `TESTY: repair the flaky test ${suspect.file}`

function failureLines(suspect, items) {
  const latest = items.at(-1).finding
  const lines = [...new Set(items.flatMap(item => item.finding.failingLines ?? []))].sort((a, b) => a - b)
  const where = lines.length > 0 ? `line ${lines.join(', ')}` : 'no failing line was recorded'
  return [
    `\`sample/${suspect.file}\` (${where}). It was tested from ${items[0].finding.startedAt ?? 'an unknown time'} to ${latest.finishedAt ?? 'an unknown time'}.`,
    '',
    ...measureLines(items)
  ]
}

function changeLines(patch, diff) {
  const { before, after } = beforeAfter(diff)
  return [`Tirion changed only \`${patch.file}\`.`, '', 'Before:', ...codeBlock(before), '', 'After:', ...codeBlock(after)]
}

function proofLines(items, patch) {
  const { fixed, broken } = patch.status
  return [
    `- The repaired test passed ${fixed.passed} of ${fixed.total} repeated runs, under the same conditions in which it failed before.`,
    `- Against an app whose Reject button was deliberately broken, the repaired test failed as it should in ${broken.caught} of ${broken.total} runs, so it still catches a real bug.`,
    ...cleanRunLines(items, patch).filter(Boolean),
    'This is what was measured. It does not mean the test can never be flaky again.'
  ]
}

const issueLine = issue => `- ${issue.rule} (${issue.severity}) ${issue.file}${issue.line ? `, line ${issue.line}` : ''}: ${issue.message}`

function sonarLines(sonar) {
  if (!sonar) return ['SonarQube has not analysed this pull request yet. TESTY checks again in its next round, and until then the pull request stays on hold.']
  const lines = [`**${sonar.status}.** ${sonar.reason}`]
  if (sonar.failedConditions?.length > 0) lines.push(`Failed conditions: ${sonar.failedConditions.join(', ')}.`)
  if (sonar.openIssues) lines.push(`Open issues on this pull request: ${sonar.openIssues.total}.`)
  return [...lines, ...(sonar.issues ?? []).slice(0, 15).map(issueLine)]
}

const NEXT_STEP = {
  passed: 'SonarQube passed this pull request. Read the change and the proof above. If you agree, mark it ready for review and merge it yourself; TESTY never merges.',
  failed: 'Do not merge yet. SonarQube failed this pull request. TESTY gives the open issues to Tirion for another attempt, and the new patch must pass TESTY\'s own checks again before this branch is updated. You can also fix the issues by hand.',
  default: 'Wait for SonarQube. Until it reports a result for this exact commit, treat the pull request as on hold. TESTY never merges.'
}

// `items` are the saved findings of the completed rounds, oldest first; `patch` carries its verdict in `patch.status`.
export function pullRequestText({ suspect, items, patch, diff, sonar }) {
  const latest = items.at(-1).finding
  return [
    `> ${ON_PURPOSE}`,
    '',
    '## What failed and how often',
    ...failureLines(suspect, items),
    '## Why',
    plainWords(latest),
    '',
    latest.reason ?? '',
    '',
    ...sharedRecordLines(items),
    '## What changed',
    ...changeLines(patch, diff),
    '',
    '## The proof',
    ...proofLines(items, patch),
    '',
    '## SonarQube result',
    ...sonarLines(sonar),
    '',
    '## What you should do',
    NEXT_STEP[sonar?.status] ?? NEXT_STEP.default,
    ''
  ].join('\n')
}
