// The pull request parts of the morning report: whether publishing was on, and for each test the branch,
// the draft pull request and what SonarQube said about it. Read only from the files the Publisher and Gatekeeper saved.

const isRecord = name => name.endsWith('.json') && !name.endsWith('.sonar.json') && name !== 'state.json'

// The newest saved publication per suspect, with the SonarQube reading that belongs to its pushed commit.
export function publicationsBySuspect(store) {
  const bySuspect = {}
  for (const name of store.list('publish').filter(isRecord)) {
    const record = store.readJson(`publish/${name}`)
    if (!record?.suspect || (bySuspect[record.suspect] && bySuspect[record.suspect].published.committedAt > (record.committedAt ?? ''))) continue
    const reading = store.readJson(`publish/${record.findingId}.sonar.json`)
    bySuspect[record.suspect] = { published: record, sonar: reading?.commit && reading.commit === record.commit ? reading : null }
  }
  return bySuspect
}

const issueLine = issue => `  - ${issue.rule} (${issue.severity}) ${issue.file}${issue.line ? `, line ${issue.line}` : ''}: ${issue.message}`

function sonarLines(sonar) {
  if (!sonar) return ['SonarQube result for the pushed commit: **unknown**. No finished analysis for this exact commit has been seen yet, so the pull request stays on hold.']
  const issues = sonar.issues?.length > 0 ? ['Open issues:', ...sonar.issues.slice(0, 10).map(issueLine)] : []
  return [`SonarQube result for the pushed commit: **${sonar.status}**. ${sonar.reason}${sonar.openIssues ? ` Open issues: ${sonar.openIssues.total}.` : ''}`, ...issues]
}

// Inside a test's section: the branch, the draft pull request and the SonarQube result.
export function pullRequestLines(publication) {
  const published = publication?.published
  if (!published) return []
  const pullRequest = published.pullRequest
  const where = pullRequest ? `draft pull request #${pullRequest.number} (${pullRequest.state === 'OPEN' ? 'open' : pullRequest.state.toLowerCase()}): ${pullRequest.url}` : 'no pull request yet'
  return [`Branch \`${published.branch}\`${published.pushedAt ? ' (pushed)' : ' (not pushed yet)'}; ${where}.`, '', ...(pullRequest ? [...sonarLines(publication.sonar), ''] : [])]
}

// The "what needs you" line for a patch that has a pull request, or null.
export function publicationNeed(suspect, publication, disposition) {
  const pullRequest = publication?.published?.pullRequest
  if (!pullRequest || !disposition) return null
  if (disposition.disposition === 'ready-for-review') return `${suspect.file}: SonarQube passed draft pull request #${pullRequest.number} (${pullRequest.url}). Read it, and merge it yourself if you agree.`
  if (disposition.disposition === 'held') return `${suspect.file}: draft pull request #${pullRequest.number} (${pullRequest.url}) is on hold, because ${disposition.why}.`
  return null
}

// The "Pull requests" section: on or off, and why.
export function publishingLines(store) {
  const state = store.readJson('publish/state.json')
  if (!state) return ['Publishing: not checked yet.']
  if (!state.on) return [`${state.reason} Verified patches were kept in \`patches/\`. Nothing was pushed and no pull request was opened.`]
  return ['Publishing: **on**. Each verified patch is committed to its own `testy/` branch, pushed (never to main, never forced) and opened as one draft pull request. TESTY never merges.']
}
