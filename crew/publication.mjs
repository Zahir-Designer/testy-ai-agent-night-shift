import { findingId } from './finding-id.mjs'

// What the Publisher and the Gatekeeper saved about one finding. They write separate files, so neither
// can overwrite what the other knows: publish/<id>.json (the branch and pull request) and publish/<id>.sonar.json
// (the latest SonarQube reading of that pull request).
const publishedFile = id => `publish/${id}.json`
const sonarFile = id => `publish/${id}.sonar.json`

export function readPublication(ctx, suspect) {
  const id = findingId(ctx.repoRoot, suspect)
  const published = ctx.store.readJson(publishedFile(id))
  const reading = ctx.store.readJson(sonarFile(id))
  // A reading belongs to one commit. Once a newer commit is pushed, the old reading says nothing about it.
  const sonar = published?.commit && reading?.commit === published.commit ? reading : null
  return { id, published, sonar }
}

// Publishing is off unless a repository is named (TESTY_GITHUB_REPO) and this shift was started with --publish.
export function publishingState(ctx) {
  const reasons = []
  if (!ctx.deps?.github?.enabled) reasons.push(ctx.deps?.github?.reason ?? 'TESTY_GITHUB_REPO is not set')
  if (!ctx.config?.publish) reasons.push('this shift was not started with --publish')
  return reasons.length === 0 ? { on: true } : { on: false, reason: `Publishing is off: ${reasons.join(' and ')}.` }
}

// The fingerprint of the pull request text last sent to GitHub. The Publisher and the Gatekeeper both edit that text,
// so both read this one note to know whether the text on GitHub is already current. It is plain text, not part of the
// publication record, so neither role can overwrite what the other knows.
const sentBodyFile = id => `publish/${id}.body-hash.txt`
export const readSentBodyHash = (ctx, id) => ctx.store.readText(sentBodyFile(id))?.trim() || null
export const saveSentBodyHash = (ctx, id, hash) => ctx.store.writeText(sentBodyFile(id), `${hash}\n`)

export const savePublication = (ctx, id, value) => ctx.store.writeJson(publishedFile(id), value)
export const saveSonarReading = (ctx, id, value) => ctx.store.writeJson(sonarFile(id), value)

const MAX_ISSUES_IN_TASK = 15

const describeIssue = issue => `- ${issue.rule} (${issue.severity}) ${issue.file}${issue.line ? ` line ${issue.line}` : ''}: ${issue.message}`

// The words handed to Tirion when SonarQube failed the pull request holding its last patch, or null when it did not.
export function sonarFollowUp(ctx, suspect) {
  const { published, sonar } = readPublication(ctx, suspect)
  if (!published || sonar?.status !== 'failed') return null
  const issues = (sonar.issues ?? []).slice(0, MAX_ISSUES_IN_TASK).map(describeIssue)
  return {
    patchId: published.patchId,
    text: [`SonarQube failed the pull request holding your last patch (${sonar.reason}). Open issues:`, ...(issues.length > 0 ? issues : ['- none were listed'])].join('\n')
  }
}
