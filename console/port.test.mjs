import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:net'
import { readFile } from 'node:fs/promises'
import { parseEnv } from 'node:util'
import { DEFAULT_PORT, listenOnPort, portInUseMessage, readPort } from './port.mjs'
import { createConsoleServer } from './server.mjs'
import { request } from 'node:http'

test('without TESTY_PORT the console keeps its usual port', () => {
  assert.equal(DEFAULT_PORT, 4180)
  assert.equal(readPort({}), 4180)
  assert.equal(readPort({ TESTY_PORT: '' }), 4180)
})

test('an empty TESTY_PORT= line, as in .env.example, means the usual port', async () => {
  const example = await readFile(new URL('../.env.example', import.meta.url), 'utf8')
  assert.match(example, /^TESTY_PORT=$/m)
  assert.equal(parseEnv(example).TESTY_PORT, '')
  assert.equal(readPort(parseEnv(example)), DEFAULT_PORT)
})

test('TESTY_PORT is a whole number from 1024 to 65535 and nothing else', () => {
  assert.equal(readPort({ TESTY_PORT: '1024' }), 1024)
  assert.equal(readPort({ TESTY_PORT: '65535' }), 65_535)
  assert.equal(readPort({ TESTY_PORT: '4999' }), 4999)
  for (const bad of ['1023', '65536', '0', '-5', '80', '4180.5', '4e3', '0x1000', ' 4999', '4999 ', 'abc', '49 99', '+4999', '99999999999999999999']) {
    assert.throws(() => readPort({ TESTY_PORT: bad }), /TESTY_PORT must be a whole number from 1024 to 65535/, bad)
  }
})

test('a port that is already in use is explained in one plain sentence that says what to do', async () => {
  const blocker = createServer()
  await new Promise(done => blocker.listen(0, '127.0.0.1', done))
  const { port } = blocker.address()
  const server = createConsoleServer({ runsDir: '/nonexistent' })
  try {
    await assert.rejects(listenOnPort(server, port), error => {
      assert.equal(error.message, portInUseMessage(port))
      return true
    })
    assert.match(portInUseMessage(port), new RegExp(`^Port ${port} is already in use, [^.]*TESTY_PORT=\\d+ npm start\\.$`))
    assert.equal(portInUseMessage(port).split('\n').length, 1)
  } finally {
    await new Promise(done => blocker.close(done))
  }
})

test('another error while starting is not hidden behind the port message', async () => {
  const server = createConsoleServer({ runsDir: '/nonexistent' })
  await assert.rejects(listenOnPort(server, 1, '203.0.113.1'), error => !error.message.includes('already in use'))
})

function call(port, headers) {
  return new Promise((resolve, reject) => {
    const sent = request({ host: '127.0.0.1', port, method: 'POST', path: '/api/stop', headers }, response => {
      response.resume()
      response.on('end', () => resolve(response.statusCode))
    })
    sent.on('error', reject)
    sent.end('{}')
  })
}

test('the Host and Origin protections follow the chosen port', async () => {
  const server = createConsoleServer({ runsDir: '/nonexistent' })
  await listenOnPort(server, 0)
  const { port } = server.address()
  try {
    const same = { host: `127.0.0.1:${port}`, origin: `http://127.0.0.1:${port}`, 'content-type': 'application/json' }
    assert.equal(await call(port, same), 409, 'accepted: the request reached the stop handler, which has nothing to stop')
    assert.equal(await call(port, { ...same, origin: 'http://127.0.0.1:4180' }), 403)
    assert.equal(await call(port, { ...same, host: '127.0.0.1:4180' }), 403)
  } finally {
    await new Promise(done => server.close(done))
  }
})
