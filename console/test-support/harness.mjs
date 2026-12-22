// A real console server on an ephemeral loopback port, plus a small HTTP client that can set any header.
// Used only by the console's own tests. Nothing here contacts the internet.
import { request } from 'node:http'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createConsoleServer } from '../server.mjs'

const WAIT_STEP_MS = 20
const WAIT_LIMIT_MS = 10_000

function sendRequest({ port, method, path, body, headers }) {
  const payload = body === undefined ? undefined : JSON.stringify(body)
  const sent = {
    host: `127.0.0.1:${port}`,
    ...(payload !== undefined && { origin: `http://127.0.0.1:${port}`, 'content-type': 'application/json' }),
    ...headers
  }
  for (const name of Object.keys(sent)) if (sent[name] === undefined) delete sent[name]
  return new Promise((resolve, reject) => {
    const call = request({ host: '127.0.0.1', port, method, path, headers: sent }, response => {
      let text = ''
      response.on('data', chunk => { text += chunk })
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, text, json: () => JSON.parse(text) }))
    })
    call.on('error', reject)
    call.end(payload)
  })
}

export async function startConsole(options = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'testy-console-test-'))
  const server = createConsoleServer({ runsDir: join(dir, 'runs'), repoRoot: dir, ...options })
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  const { port } = server.address()
  return {
    dir,
    port,
    runsDir: join(dir, 'runs'),
    api: server.api,
    call: (method, path, body, headers) => sendRequest({ port, method, path, body, headers }),
    async close() {
      await new Promise(done => server.close(done))
      await rm(dir, { recursive: true, force: true })
    }
  }
}

// Checks `look` until it gives something other than a falsy value, or fails the test after a time limit.
export async function waitFor(look, what) {
  const deadline = Date.now() + WAIT_LIMIT_MS
  while (Date.now() < deadline) {
    const found = await look()
    if (found) return found
    await new Promise(done => setTimeout(done, WAIT_STEP_MS))
  }
  throw new Error(`Timed out waiting for ${what}`)
}

export const idle = console_ => waitFor(async () => (await console_.call('GET', '/api/overview')).json().busy === null, 'TESTY to be idle')
