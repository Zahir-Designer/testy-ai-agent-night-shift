import { publishingState, readPublication, saveSonarReading } from '../publication.mjs'
import { refreshPullRequestText } from '../pull-request-refresh.mjs'
import { NOT_CONFIGURED, failedConditionsOf, gateVerdict, getJson, sonarConnection } from '../sonar-http.mjs'
import { SUSPECTS } from '../suspects.mjs'
import { guarded, latestPatch, patrolKey } from './common.mjs'

const ROLE = 'Gatekeeper'
const DEFINITIVE = ['passed', 'failed']
export const SONAR_WAIT_DEFAULTS = { waitMs: 5 * 60_000, pollMs: 15_000 }

function summarizeIssues(issues) {
  const severities = issues.facets?.find(facet => facet.property === 'severities')?.values ?? []
  return { total: issues.total ?? 0, bySeverity: Object.fromEntries(severities.map(({ val, count }) => [val, count])) }
}

// Reads the real quality gate of the main branch and its open issues. The status is passed, failed, unknown or not-configured;
// anything except passed holds. This role never merges, pushes or publishes. The gate on main says nothing about a new
// repair: a repair is judged by the result for its own pull request (see `readPullRequestGate`).
export async function readGate({ env = process.env, fetchImpl = fetch } = {}) {
  const connection = sonarConnection(env, fetchImpl)
  if (!connection) return NOT_CONFIGURED
  const { host, key, headers } = connection
  const branch = env.SONAR_BRANCH ? `&branch=${encodeURIComponent(env.SONAR_BRANCH)}` : ''
  try {
    const gate = (await getJson(fetchImpl, `${host}/api/qualitygates/project_status?projectKey=${key}${branch}`, headers)).projectStatus
    const issues = await getJson(fetchImpl, `${host}/api/issues/search?componentKeys=${key}&resolved=false&ps=1&facets=severities${branch}`, headers)
    return {
      ...gateVerdict(gate),
      gateStatus: gate.status,
      failedConditions: failedConditionsOf(gate),
      openIssues: summarizeIssues(issues),
      checkedAt: new Date().toISOString()
    }
  } catch (error) {
    return { status: 'failed', reason: `The quality gate could not be read: ${error.message}` }
  }
}

// ---- the result for each pull request ----

// A reading belongs to one commit. A later "unknown" never wipes out a passed or failed result for the same commit,
// because a finished analysis of that commit does not change.
function worthKeeping(previous, reading) {
  return !(reading.status === 'unknown' && previous?.commit === reading.commit && DEFINITIVE.includes(previous.status))
}

async function readOnePullRequest(ctx, suspect, { id, published }) {
  const { number } = published.pullRequest
  const waiting = { waitMs: ctx.config.sonarWaitMs ?? SONAR_WAIT_DEFAULTS.waitMs, pollMs: ctx.config.sonarPollMs ?? SONAR_WAIT_DEFAULTS.pollMs }
  const reading = { ...await ctx.deps.readPullRequestGate({ pullRequest: number, commit: published.commit, ...waiting, signal: ctx.signal }), patrol: ctx.patrol, commit: published.commit }
  const previous = readPublication(ctx, suspect).sonar
  const kept = worthKeeping(previous, reading) ? reading : previous
  saveSonarReading(ctx, id, kept)
  ctx.log(ROLE, `SonarQube for pull request #${number}: ${kept.status}. ${kept.reason}`)
  return kept
}

// The pull request text shows SonarQube's result, so a finished result is written into it in the same round. A text that
// cannot be updated is tried again next round; it must never fail this one.
async function updatePullRequestText(ctx, suspect, reading) {
  if (!DEFINITIVE.includes(reading.status)) return
  try {
    if (await refreshPullRequestText(ctx, suspect) === 'updated') ctx.log(ROLE, `Updated the text of the ${suspect.id} pull request with SonarQube's ${reading.status} result`)
  } catch (error) {
    if (ctx.signal?.aborted) throw error
    ctx.log(ROLE, `The text of the ${suspect.id} pull request could not be updated: ${error.message}. TESTY tries again in the next round.`)
  }
}

// Only a pull request that is open and holds a pushed commit has a result to read.
async function readPullRequests(ctx) {
  const readings = {}
  for (const suspect of SUSPECTS) {
    const publication = readPublication(ctx, suspect)
    const { published } = publication
    if (published?.pullRequest?.state !== 'OPEN' || !published.pushedAt) continue
    readings[suspect.id] = await guarded(ctx, ROLE, `${patrolKey(ctx.patrol)}/gatekeeper/${suspect.id}`, () => readOnePullRequest(ctx, suspect, publication))
    await updatePullRequestText(ctx, suspect, readings[suspect.id])
  }
  return readings
}

// ---- the decision for each patch ----

// With publishing on, a patch is judged by its own pull request. With it off, by the quality gate, as before.
function clearance(ctx, suspect, gate, publishing) {
  if (!publishing) return { cleared: gate.status === 'passed', why: `the quality gate is ${gate.status}` }
  const { published, sonar } = readPublication(ctx, suspect)
  if (!published?.pullRequest) return { cleared: false, why: 'it has no pull request yet' }
  if (!sonar) return { cleared: false, why: 'SonarQube has no result for the pushed commit yet' }
  return { cleared: sonar.status === 'passed', why: `SonarQube says ${sonar.status} for pull request #${published.pullRequest.number}` }
}

function dispositions(ctx, gate, publishing) {
  const result = {}
  for (const suspect of SUSPECTS) {
    const patch = latestPatch(ctx, suspect.id)
    if (!patch?.status) continue
    if (patch.status.status !== 'verified') {
      result[suspect.id] = { patchId: patch.id, disposition: 'not-ready' }
      continue
    }
    const { cleared, why } = clearance(ctx, suspect, gate, publishing)
    result[suspect.id] = { patchId: patch.id, disposition: cleared ? 'ready-for-review' : 'held', why }
  }
  return result
}

export async function guard(ctx) {
  const gate = await guarded(ctx, ROLE, `${patrolKey(ctx.patrol)}/gatekeeper`, async () => {
    const reading = await ctx.deps.readGate()
    ctx.log(ROLE, `Quality gate ${reading.status}. ${reading.reason}`)
    return reading
  })
  const verdict = gate.status === 'error' ? { status: 'failed', reason: gate.error } : gate
  const publishing = publishingState(ctx).on
  const pullRequests = publishing ? await readPullRequests(ctx) : {}
  const held = dispositions(ctx, verdict, publishing)
  ctx.store.writeJson(`patrols/${patrolKey(ctx.patrol)}/gatekeeper.json`, { gate: verdict, pullRequests, patches: held })
  return { gate: verdict.status, patches: held }
}
