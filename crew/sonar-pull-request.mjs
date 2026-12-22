// The SonarQube result for one pull request. The quality gate on main says nothing about a new repair, so this reads
// the pull request's own analysis, waits a bounded time for it to appear, and accepts it only when it is for the
// commit that was pushed. A missing, old or unfinished result is `unknown`, never a pass.
import { sleep } from './sleep.mjs'
import { NOT_CONFIGURED, failedConditionsOf, gateVerdict, getJson, sonarConnection } from './sonar-http.mjs'

const MAX_ISSUES = 50
const MAX_MESSAGE_CHARS = 300
const shortSha = sha => (sha ? sha.slice(0, 8) : 'none')

// Is the pull request's analysis there, for this commit, and finished? `reason` says what is missing when it is not.
async function analysisFor(connection, { pullRequest, commit }) {
  const { host, key, fetchImpl, headers } = connection
  const { pullRequests = [] } = await getJson(fetchImpl, `${host}/api/project_pull_requests/list?project=${key}`, headers)
  const found = pullRequests.find(item => String(item.key) === String(pullRequest))
  if (!found) return { ready: false, reason: `SonarQube has no analysis for pull request ${pullRequest} yet.` }
  if (found.commit?.sha !== commit) return { ready: false, reason: `SonarQube's latest analysis of pull request ${pullRequest} is for commit ${shortSha(found.commit?.sha)}, not the pushed commit ${shortSha(commit)}.` }
  const gate = found.status?.qualityGateStatus
  if (!gate || gate === 'NONE') return { ready: false, reason: `SonarQube has not finished analysing pull request ${pullRequest} (no quality gate result yet).` }
  return { ready: true, analysisDate: found.analysisDate ?? null }
}

const issueFile = (projectKey, component) => (component.startsWith(`${projectKey}:`) ? component.slice(projectKey.length + 1) : component)

function describeIssues(connection, issues) {
  const severities = issues.facets?.find(facet => facet.property === 'severities')?.values ?? []
  return {
    openIssues: { total: issues.total ?? 0, bySeverity: Object.fromEntries(severities.map(({ val, count }) => [val, count])) },
    issues: (issues.issues ?? []).slice(0, MAX_ISSUES).map(issue => ({
      rule: issue.rule, severity: issue.severity, file: issueFile(connection.projectKey, issue.component ?? ''), line: issue.line ?? null, message: String(issue.message ?? '').slice(0, MAX_MESSAGE_CHARS)
    }))
  }
}

async function readResult(connection, { pullRequest }) {
  const { host, key, fetchImpl, headers } = connection
  const gate = (await getJson(fetchImpl, `${host}/api/qualitygates/project_status?projectKey=${key}&pullRequest=${encodeURIComponent(pullRequest)}`, headers)).projectStatus
  const issues = await getJson(fetchImpl, `${host}/api/issues/search?componentKeys=${key}&pullRequest=${encodeURIComponent(pullRequest)}&resolved=false&ps=${MAX_ISSUES}&facets=severities`, headers)
  return { ...gateVerdict(gate), gateStatus: gate.status, failedConditions: failedConditionsOf(gate), ...describeIssues(connection, issues) }
}

async function tryAnalysis(connection, target) {
  try {
    return await analysisFor(connection, target)
  } catch (error) {
    return { ready: false, reason: `The analysis of pull request ${target.pullRequest} could not be read: ${error.message}.` }
  }
}

// Reads the pull request's SonarQube result: passed, failed (with its open issues), unknown, or not-configured.
// It looks at once and then every `pollMs` for at most `waitMs`; a result that never appears in that time is `unknown`.
export async function readPullRequestGate({ env = process.env, fetchImpl = fetch, pullRequest, commit, waitMs, pollMs, signal, now = Date.now, pause = sleep }) {
  const connection = sonarConnection(env, fetchImpl)
  if (!connection) return NOT_CONFIGURED
  const deadline = now() + waitMs
  for (;;) {
    const analysis = await tryAnalysis(connection, { pullRequest, commit })
    if (analysis.ready) return finish(connection, { pullRequest, commit, analysis })
    if (signal?.aborted || now() + pollMs > deadline) return { status: 'unknown', reason: `${analysis.reason} Waited ${Math.round(waitMs / 1000)}s, so the result is unknown and the pull request stays on hold.`, commit, pullRequest }
    await pause(pollMs, signal)
  }
}

async function finish(connection, { pullRequest, commit, analysis }) {
  try {
    return { ...(await readResult(connection, { pullRequest })), commit, pullRequest, analysisDate: analysis.analysisDate, checkedAt: new Date().toISOString() }
  } catch (error) {
    return { status: 'unknown', reason: `The result for pull request ${pullRequest} could not be read: ${error.message}.`, commit, pullRequest }
  }
}
