import { SUSPECTS } from '../suspects.mjs'
import { guarded, latestPatch, patrolKey } from './common.mjs'

const ROLE = 'Gatekeeper'
const DEFAULT_HOST = 'https://sonarcloud.io'
const REQUEST_TIMEOUT_MS = 20_000

async function getJson(fetchImpl, url, headers) {
  const response = await fetchImpl(url, { headers, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
  if (!response.ok) throw new Error(`SonarQube Cloud answered HTTP ${response.status}`)
  return response.json()
}

function summarizeIssues(issues) {
  const severities = issues.facets?.find(facet => facet.property === 'severities')?.values ?? []
  return { total: issues.total ?? 0, bySeverity: Object.fromEntries(severities.map(({ val, count }) => [val, count])) }
}

// SonarQube answers NONE before it has computed a gate. That is not a failure and not a pass.
function gateVerdict(gate) {
  if (gate.status === 'OK') return { status: 'passed', reason: 'SonarQube Cloud quality gate reports OK.' }
  if (gate.status === 'NONE') return { status: 'unknown', reason: 'SonarQube Cloud has not computed a quality gate yet (status NONE), so the result is unknown.' }
  return { status: 'failed', reason: `SonarQube Cloud quality gate reports ${gate.status}.` }
}

// Reads the real quality gate and open issues. The status is passed, failed, unknown or not-configured;
// anything except passed holds every patch. This role never merges, pushes or publishes.
export async function readGate({ env = process.env, fetchImpl = fetch } = {}) {
  const projectKey = env.SONAR_PROJECT_KEY
  if (!projectKey) return { status: 'not-configured', reason: 'SONAR_PROJECT_KEY is not set, so no quality gate was read.' }
  const host = (env.SONAR_HOST_URL || DEFAULT_HOST).replace(/\/$/, '')
  const headers = env.SONAR_TOKEN ? { Authorization: `Bearer ${env.SONAR_TOKEN}` } : {}
  const branch = env.SONAR_BRANCH ? `&branch=${encodeURIComponent(env.SONAR_BRANCH)}` : ''
  const key = encodeURIComponent(projectKey)
  try {
    const gate = (await getJson(fetchImpl, `${host}/api/qualitygates/project_status?projectKey=${key}${branch}`, headers)).projectStatus
    const issues = await getJson(fetchImpl, `${host}/api/issues/search?componentKeys=${key}&resolved=false&ps=1&facets=severities${branch}`, headers)
    const failedConditions = (gate.conditions ?? []).filter(condition => condition.status === 'ERROR').map(condition => condition.metricKey)
    return {
      ...gateVerdict(gate),
      gateStatus: gate.status,
      failedConditions,
      openIssues: summarizeIssues(issues),
      checkedAt: new Date().toISOString()
    }
  } catch (error) {
    return { status: 'failed', reason: `The quality gate could not be read: ${error.message}` }
  }
}

function dispositions(ctx, gate) {
  const result = {}
  for (const suspect of SUSPECTS) {
    const patch = latestPatch(ctx, suspect.id)
    if (!patch?.status) continue
    const verified = patch.status.status === 'verified'
    result[suspect.id] = { patchId: patch.id, disposition: verified ? (gate.status === 'passed' ? 'ready-for-review' : 'held') : 'not-ready' }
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
  const held = dispositions(ctx, verdict)
  ctx.store.writeJson(`patrols/${patrolKey(ctx.patrol)}/gatekeeper.json`, { gate: verdict, patches: held })
  return { gate: verdict.status, patches: held }
}
