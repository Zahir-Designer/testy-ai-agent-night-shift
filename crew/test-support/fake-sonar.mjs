// A stand-in for the SonarQube Cloud web API, used only by the crew's own tests. `analysisFor(pullRequestKey)` says what
// SonarQube would know about a pull request: nothing (null), or { sha, gate: 'OK' | 'ERROR' | 'NONE', issues }.
// The main branch always answers with a passing gate, so a test can show that this never clears a repair.
import { createServer } from 'node:http'

const json = (response, body, status = 200) => {
  response.writeHead(status, { 'content-type': 'application/json' })
  response.end(JSON.stringify(body))
}

export async function startFakeSonar(analysisFor) {
  const requests = []
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1')
    requests.push(`${url.pathname}${url.search}`)
    const pullRequest = url.searchParams.get('pullRequest')
    const analysis = pullRequest ? analysisFor(pullRequest) : null
    if (url.pathname === '/api/project_pull_requests/list') {
      const keys = Array.from({ length: 9 }, (_, index) => String(index + 1)).filter(key => analysisFor(key))
      return json(response, { pullRequests: keys.map(key => ({ key, analysisDate: '2026-12-23T10:00:00+0000', commit: { sha: analysisFor(key).sha }, status: { qualityGateStatus: analysisFor(key).gate } })) })
    }
    if (url.pathname === '/api/qualitygates/project_status') {
      return json(response, { projectStatus: { status: pullRequest ? (analysis?.gate ?? 'NONE') : 'OK', conditions: analysis?.gate === 'ERROR' ? [{ status: 'ERROR', metricKey: 'new_violations' }] : [] } })
    }
    if (url.pathname === '/api/issues/search') {
      const issues = analysis?.issues ?? []
      return json(response, { total: issues.length, issues, facets: [{ property: 'severities', values: [{ val: 'MAJOR', count: issues.length }] }] })
    }
    return json(response, { errors: [{ msg: 'unknown' }] }, 404)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  return { url: `http://127.0.0.1:${server.address().port}`, requests, close: () => new Promise(resolve => server.close(resolve)) }
}
