import { createServer } from 'node:http'
import { readFile, mkdir, readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { executeRun, load, save } from './investigation.mjs'

const root = fileURLToPath(new URL('./', import.meta.url))
const runs = join(root, 'runs')
const origin = 'http://127.0.0.1:4180'
let active = null
export function allowedWrite(request) {
  return request.headers.host === '127.0.0.1:4180' && request.headers.origin === origin &&
    request.headers['content-type'] === 'application/json' &&
    (!request.headers['sec-fetch-site'] || request.headers['sec-fetch-site'] === 'same-origin')
}
async function listRuns() {
  const names = (await readdir(runs)).filter(name => /^[\w-]+$/.test(name)).sort().reverse()
  return (await Promise.all(names.map(name => load(join(runs, name, 'run.json'))))).filter(Boolean)
}
async function start(state) {
  if (active) return false
  active = state.id
  state.status = 'running'
  delete state.error
  delete state.errorKind
  delete state.endedAt
  try {
    await mkdir(join(runs, state.id), { recursive: true })
    await save(join(runs, state.id, 'run.json'), state)
  } catch (error) {
    active = null
    throw error
  }
  executeRun(join(runs, state.id), state).catch(async error => {
    state.status = 'error'
    state.errorKind = 'infrastructure'
    state.error = error.message
    await save(join(runs, state.id, 'run.json'), state)
  }).catch(error => console.error('Could not save failed run:', error.message)).finally(() => { active = null })
  return true
}
export function createConsoleServer() {
  return createServer(async (request, response) => {
    const send = (status, value, type = 'application/json') => {
      response.writeHead(status, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" })
      response.end(type === 'application/json' ? JSON.stringify(value) : value)
    }
    try {
      if (request.headers.host !== '127.0.0.1:4180') return send(403, { error: 'Use the loopback address 127.0.0.1:4180' })
      const url = new URL(request.url, origin)
      if (request.method === 'GET' && ['/', '/app.js', '/style.css'].includes(url.pathname)) {
        const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
        return send(200, await readFile(join(root, 'public', file), 'utf8'), file.endsWith('.html') ? 'text/html' : file.endsWith('.css') ? 'text/css' : 'text/javascript')
      }
      if (request.method === 'GET' && url.pathname === '/api/state') {
        const history = await listRuns()
        const id = url.searchParams.get('id') || active || history[0]?.id
        if (id && !/^[\w-]{1,100}$/.test(id)) return send(400, { error: 'Invalid run ID' })
        const state = id ? history.find(run => run.id === id) : null
        const dir = state && join(runs, state.id)
        let report = '', log = ''
        if (dir) {
          for (const file of ['report.md', 'events.jsonl']) {
            try {
              const text = await readFile(join(dir, file), 'utf8')
              if (file === 'report.md') report = text; else log = text
            } catch (error) { if (error.code !== 'ENOENT') throw error }
          }
        }
        return send(200, { active, history, state, evidence: dir ? await load(join(dir, 'evidence.json'), await load(join(dir, 'investigator.json'), [])) : [], report, log })
      }
      if (request.method === 'POST' && url.pathname === '/api/runs') {
        if (!allowedWrite(request)) return send(403, { error: 'Same-origin JSON requests only' })
        if (active) return send(409, { error: 'Wait for the active run to finish' })
        let raw = ''
        for await (const chunk of request) { raw += chunk; if (raw.length > 2048) return send(413, { error: 'Request too large' }) }
        let body
        try { body = JSON.parse(raw) } catch { return send(400, { error: 'Invalid JSON' }) }
        if (Object.keys(body ?? {}).some(k => !['attempts', 'resumeId'].includes(k))) return send(400, { error: 'Only bundled fixture supported; unknown option' })
        if (body?.resumeId) {
          if (typeof body.resumeId !== 'string' || !/^[\w-]{1,100}$/.test(body.resumeId)) return send(400, { error: 'Invalid run ID' })
          const state = await load(join(runs, body.resumeId, 'run.json'))
          if (!state) return send(404, { error: 'Run not found' })
          if (state.status !== 'complete' && !await start(state)) return send(409, { error: 'A run is already active' })
          return send(202, { id: state.id })
        }
        if (!Number.isInteger(body?.attempts) || body.attempts < 1 || body.attempts > 30) return send(400, { error: 'Attempts must be an integer from 1 to 30' })
        const id = `${new Date().toISOString().replaceAll(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`
        const state = { id, attempts: body.attempts, status: 'running', startedAt: new Date().toISOString(), fixture: 'bundled expense fixture' }
        if (!await start(state)) return send(409, { error: 'A run is already active' })
        return send(202, { id })
      }
      send(404, { error: 'Not found' })
    } catch (error) { send(500, { error: error.message }) }
  })
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await mkdir(runs, { recursive: true })
  // Recover the interrupted run automatically; the same disk artifacts are reused.
  const server = createConsoleServer()
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(4180, '127.0.0.1', resolve)
  })
  const interrupted = (await listRuns()).find(run => run.status === 'running')
  if (interrupted) await start(interrupted)
  console.log(`TESTY · ${origin}`)
}
