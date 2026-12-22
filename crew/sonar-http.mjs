// How TESTY talks to SonarQube Cloud: one place for the address, the sign-in header and the meaning of a gate status.
const DEFAULT_HOST = 'https://sonarcloud.io'
const REQUEST_TIMEOUT_MS = 20_000

export async function getJson(fetchImpl, url, headers) {
  const response = await fetchImpl(url, { headers, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
  if (!response.ok) throw new Error(`SonarQube Cloud answered HTTP ${response.status}`)
  return response.json()
}

// Null when no project is named. The token is optional (a public project needs none) and is only ever sent, never kept.
export function sonarConnection(env, fetchImpl = fetch) {
  if (!env.SONAR_PROJECT_KEY) return null
  return {
    fetchImpl,
    projectKey: env.SONAR_PROJECT_KEY,
    key: encodeURIComponent(env.SONAR_PROJECT_KEY),
    host: (env.SONAR_HOST_URL || DEFAULT_HOST).replace(/\/$/, ''),
    headers: env.SONAR_TOKEN ? { Authorization: `Bearer ${env.SONAR_TOKEN}` } : {}
  }
}

export const NOT_CONFIGURED = { status: 'not-configured', reason: 'SONAR_PROJECT_KEY is not set, so no quality gate was read.' }

// SonarQube answers NONE before it has computed a gate. That is not a failure and not a pass.
export function gateVerdict(gate) {
  if (gate.status === 'OK') return { status: 'passed', reason: 'SonarQube Cloud quality gate reports OK.' }
  if (gate.status === 'NONE') return { status: 'unknown', reason: 'SonarQube Cloud has not computed a quality gate yet (status NONE), so the result is unknown.' }
  return { status: 'failed', reason: `SonarQube Cloud quality gate reports ${gate.status}.` }
}

export const failedConditionsOf = gate => (gate.conditions ?? []).filter(condition => condition.status === 'ERROR').map(condition => condition.metricKey)
