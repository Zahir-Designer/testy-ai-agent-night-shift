import test from 'node:test'
import assert from 'node:assert/strict'
import { allowedWrite } from './guard.mjs'

test('write boundary rejects missing Origin, foreign sites, hosts and content types', () => {
  const headers = { host: '127.0.0.1:4180', origin: 'http://127.0.0.1:4180', 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' }
  assert.equal(allowedWrite({ headers }), true)
  for (const patch of [{ origin: undefined }, { origin: 'https://evil.example' }, { host: 'evil.example:4180' }, { 'content-type': 'text/plain' }, { 'sec-fetch-site': 'cross-site' }]) {
    assert.equal(allowedWrite({ headers: { ...headers, ...patch } }), false)
  }
})
