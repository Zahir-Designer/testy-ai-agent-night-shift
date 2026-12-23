import test from 'node:test'
import assert from 'node:assert/strict'
import { request } from 'node:http'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startConsole } from './test-support/harness.mjs'

test('pages come with strict headers, and unknown or escaping paths are refused', async () => {
  const site = await startConsole()
  try {
    const page = await site.call('GET', '/')
    assert.equal(page.status, 200)
    assert.match(page.headers['content-security-policy'], /default-src 'self'/)
    assert.equal(page.headers['cache-control'], 'no-store')
    assert.match(page.text, /<div id="app"/)
    for (const path of ['/%2e%2e/server.mjs', '/..%2fserver.mjs', '/nothing.js', '/style.css/../../server.mjs', '/api/unknown']) {
      assert.equal((await site.call('GET', path)).status, 404, path)
    }
    assert.equal((await site.call('GET', '/app.js')).status, 200)
  } finally { await site.close() }
})

test('a request that names another host is refused, for reading and for writing', async () => {
  const site = await startConsole()
  try {
    assert.equal((await site.call('GET', '/api/overview', undefined, { host: 'evil.example' })).status, 403)
    assert.equal((await site.call('GET', '/', undefined, { host: `evil.example:${site.port}` })).status, 403)
    assert.equal((await site.call('GET', '/', undefined, { host: `localhost.evil.example:${site.port}` })).status, 403)
    assert.equal((await site.call('GET', '/', undefined, { host: `localhost:${site.port + 1}` })).status, 403, 'only the console\'s own port')
    assert.equal((await site.call('GET', '/', undefined, { host: 'localhost' })).status, 403)
    assert.equal((await site.call('POST', '/api/stop', {}, { host: 'evil.example' })).status, 403)
  } finally { await site.close() }
})

test('a page opened as localhost is sent on to 127.0.0.1 on the same port', async () => {
  const site = await startConsole()
  const localhost = { host: `localhost:${site.port}` }
  try {
    const home = await site.call('GET', '/', undefined, localhost)
    assert.equal(home.status, 302)
    assert.equal(home.headers.location, `http://127.0.0.1:${site.port}/`)
    assert.equal(home.headers['cache-control'], 'no-store')
    for (const path of ['/index.html', '/?x=1']) {
      const page = await site.call('GET', path, undefined, localhost)
      assert.equal(page.status, 302, path)
      assert.equal(page.headers.location, `http://127.0.0.1:${site.port}/`, 'the address is fixed and ends in a slash')
    }
  } finally { await site.close() }
})

test('through localhost no part of the request reaches the redirect, and other paths are refused', async () => {
  const site = await startConsole()
  const localhost = { host: `localhost:${site.port}` }
  try {
    const paths = ['//example.com', '//example.com/x', '/\\example.com', '/%5Cexample.com', '/%5cexample.com', '/%2F%2Fexample.com', '/%2fexample.com', '/%2e%2e/', '/index.html/', '/style.css', '/style.css?x=1', '/app.js', '/index.html%00', 'http://example.com/', '*']
    for (const path of paths) {
      const answer = await site.call('GET', path, undefined, localhost)
      assert.equal(answer.status, 403, path)
      assert.equal(answer.headers.location, undefined, path)
    }
    for (const method of ['HEAD', 'POST']) assert.equal((await site.call(method, '/', undefined, localhost)).status, 403, method)
    for (const host of [`localhost:${site.port + 1}`, 'localhost', `localhost:${site.port}.evil.example`, `evil.example:${site.port}`]) {
      const answer = await site.call('GET', '/', undefined, { host })
      assert.equal(answer.status, 403, host)
      assert.equal(answer.headers.location, undefined, host)
    }
  } finally { await site.close() }
})

test('through localhost nothing but a page is answered: the API and every write stay refused', async () => {
  const site = await startConsole()
  const localhost = { host: `localhost:${site.port}` }
  try {
    for (const path of ['/api/overview', '/api/setup', '/api/shifts/x']) {
      const answer = await site.call('GET', path, undefined, localhost)
      assert.equal(answer.status, 403, path)
      assert.equal(answer.headers.location, undefined, path)
    }
    assert.equal((await site.call('POST', '/api/stop', {}, { ...localhost, origin: `http://localhost:${site.port}` })).status, 403)
    assert.equal((await site.call('POST', '/', {}, localhost)).status, 403)
    assert.equal((await site.call('PUT', '/', {}, localhost)).status, 403)
  } finally { await site.close() }
})

test('a write needs the same origin and a JSON content type', async () => {
  const site = await startConsole()
  try {
    const bad = [{ origin: undefined }, { origin: 'https://evil.example' }, { 'content-type': 'text/plain' }, { 'sec-fetch-site': 'cross-site' }]
    for (const headers of bad) assert.equal((await site.call('POST', '/api/projects/scan', { folder: '/' }, headers)).status, 403, JSON.stringify(headers))
    assert.equal((await site.call('PUT', '/api/stop', {})).status, 405)
  } finally { await site.close() }
})

test('a write body must be a small JSON object', async () => {
  const site = await startConsole()
  try {
    assert.equal((await site.call('POST', '/api/stop', ['x'])).status, 400)
    assert.equal((await site.call('POST', '/api/shifts', { preset: 'quick', note: 'x'.repeat(9000) })).status, 413)
  } finally { await site.close() }
})

test('setup answers from what it remembers, and "Check again" asks the crew check afresh', async () => {
  const asked = []
  const site = await startConsole({ deps: { runChecks: async (options = {}) => { asked.push(options.fresh === true); return [] } } })
  try {
    await site.call('GET', '/api/setup')
    const again = await site.call('POST', '/api/setup/recheck', {})
    assert.equal(again.status, 200)
    assert.deepEqual(again.json(), { checks: [] })
    assert.deepEqual(asked, [false, true])
  } finally { await site.close() }
})
test('the overview lists nothing when nothing has run, and says it is not busy', async () => {
  const site = await startConsole()
  try {
    const overview = (await site.call('GET', '/api/overview')).json()
    assert.deepEqual([overview.busy, overview.shifts, overview.jobs], [null, [], []])
    assert.deepEqual(Object.keys(overview.presets).sort(), ['overnight', 'quick'])
    assert.equal((await site.call('GET', '/api/shifts/nothing')).status, 404)
    assert.equal((await site.call('GET', '/api/shifts/..%2f..')).status, 404)
    assert.equal((await site.call('GET', '/api/jobs/missing')).status, 404)
  } finally { await site.close() }
})

test('setup reports what the crew check says, and nothing else', async () => {
  const checks = [{ name: 'Node', ready: true, message: 'v22' }, { name: 'Tirion', ready: false, message: 'Step: set TESTY_TIRION_BIN' }]
  const site = await startConsole({ deps: { runChecks: async () => checks } })
  try {
    assert.deepEqual((await site.call('GET', '/api/setup')).json(), { checks })
  } finally { await site.close() }
})

// The harness client turns a body into text, which would damage bytes, so bytes are read here.
function getBytes(port, path) {
  return new Promise((resolve, reject) => {
    const call = request({ host: '127.0.0.1', port, path, headers: { host: `127.0.0.1:${port}` } }, response => {
      const chunks = []
      response.on('data', chunk => chunks.push(chunk))
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks) }))
    })
    call.on('error', reject)
    call.end()
  })
}

const FONT = Buffer.from([0x77, 0x4f, 0x46, 0x32, 0xff, 0x00, 0x80, 0xc3, 0x28])
const PICTURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xfe, 0xff])
const SECURITY_HEADERS = ['cache-control', 'x-content-type-options', 'referrer-policy', 'content-security-policy']

async function publicFolder() {
  const dir = await mkdtemp(join(tmpdir(), 'testy-public-'))
  await mkdir(join(dir, 'fonts'), { recursive: true })
  await mkdir(join(dir, 'looks-like-a-file.png'), { recursive: true })
  await writeFile(join(dir, 'index.html'), '<main>home</main>')
  await writeFile(join(dir, 'app.js'), 'export const x = 1\n')
  await writeFile(join(dir, 'fonts', 'body-regular.woff2'), FONT)
  await writeFile(join(dir, 'logo.png'), PICTURE)
  await writeFile(join(dir, 'icon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"></svg>')
  await writeFile(join(dir, 'sunrise.json'), '{"v":1,"layers":[]}')
  await writeFile(join(dir, 'font.woff'), FONT)
  return dir
}

test('woff2, svg, png and json come from public as bytes, with their own type and the same headers as a page', async () => {
  const publicDir = await publicFolder()
  const site = await startConsole({ publicDir })
  try {
    const page = await getBytes(site.port, '/')
    const expected = {
      '/fonts/body-regular.woff2': ['font/woff2', FONT],
      '/logo.png': ['image/png', PICTURE],
      '/icon.svg': ['image/svg+xml; charset=utf-8', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')],
      '/sunrise.json': ['application/json; charset=utf-8', Buffer.from('{"v":1,"layers":[]}')],
      '/app.js': ['text/javascript; charset=utf-8', Buffer.from('export const x = 1\n')]
    }
    assert.equal(page.headers['content-type'], 'text/html; charset=utf-8')
    for (const [path, [type, bytes]] of Object.entries(expected)) {
      const answer = await getBytes(site.port, path)
      assert.equal(answer.status, 200, path)
      assert.equal(answer.headers['content-type'], type, path)
      assert.deepEqual(answer.body, bytes, path)
      for (const name of SECURITY_HEADERS) assert.equal(answer.headers[name], page.headers[name], `${path} ${name}`)
    }
    assert.equal(page.headers['cache-control'], 'no-store')
    assert.match(page.headers['content-security-policy'], /^default-src 'self'; script-src 'self'/)
  } finally {
    await site.close()
    await rm(publicDir, { recursive: true, force: true })
  }
})

test('the path rule is as strict for the new types as for the old ones', async () => {
  const publicDir = await publicFolder()
  const site = await startConsole({ publicDir })
  try {
    const paths = [
      '/fonts/Body-Regular.woff2', '/logo.PNG', '/font.woff', '/logo.png/', '/logo.png.png', '/.png', '/%2e%2e%2flogo.png', '/fonts/..%2flogo.png',
      '/fonts%2fbody-regular.woff2', '/logo.png%00', '/missing.png', '/looks-like-a-file.png', '/fonts/body_regular.woff2', '/logo.gif', '/logo.jsonx'
    ]
    for (const path of paths) {
      const answer = await getBytes(site.port, path)
      assert.ok([404, 403].includes(answer.status), `${path} gave ${answer.status}`)
      assert.notEqual(answer.status, 200, path)
    }
  } finally {
    await site.close()
    await rm(publicDir, { recursive: true, force: true })
  }
})
