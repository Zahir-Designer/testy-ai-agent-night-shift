import test from 'node:test'
import assert from 'node:assert/strict'
import { InputError } from './input-error.mjs'
import { WEBSITE_LIMITS, parseWebsiteInput } from './website-input.mjs'

const valid = { url: 'https://example.com/pricing', goal: 'Open the pricing page and choose the yearly plan.', expected: 'A yearly price and a Buy button appear.', confirmed: true }

test('a complete request is accepted and its address is normalised', () => {
  const input = parseWebsiteInput(valid)
  assert.deepEqual(input, { url: 'https://example.com/pricing', origin: 'https://example.com', goal: valid.goal, expected: valid.expected })
  assert.equal(parseWebsiteInput({ ...valid, url: 'http://127.0.0.1:8080/x' }).origin, 'http://127.0.0.1:8080')
})

test('only http and https addresses are accepted', () => {
  for (const url of ['ftp://example.com', 'file:///etc/passwd', 'javascript:alert(1)', 'data:text/html,hi', 'example.com', '', undefined, 42, 'not a url']) {
    assert.throws(() => parseWebsiteInput({ ...valid, url }), InputError, String(url))
  }
})

test('an address that carries a name, password or key is refused', () => {
  for (const url of ['https://user:pw@example.com/', 'https://user@example.com/', 'https://example.com/?token=abc', 'https://example.com/?api_key=1', 'https://example.com/?password=x']) {
    assert.throws(() => parseWebsiteInput({ ...valid, url }), InputError, url)
  }
})

test('passwords typed into the description are refused, so they are never stored', () => {
  for (const goal of ['Sign in with password: hunter2', 'My password is hunter2', 'use token=abc123', 'api key: sk-123']) {
    assert.throws(() => parseWebsiteInput({ ...valid, goal }), /never stores/, goal)
  }
  assert.throws(() => parseWebsiteInput({ ...valid, expected: 'secret = 1234' }), /never stores/)
})

test('the goal and the expected result must be written and not too long', () => {
  for (const patch of [{ goal: '' }, { goal: '   ' }, { goal: 5 }, { expected: '' }, { expected: undefined }, { goal: 'x'.repeat(WEBSITE_LIMITS.goalChars + 1) }, { expected: 'x'.repeat(WEBSITE_LIMITS.expectedChars + 1) }]) {
    assert.throws(() => parseWebsiteInput({ ...valid, ...patch }), InputError, JSON.stringify(patch).slice(0, 40))
  }
})

test('the person must confirm they may test the site, and only a real true counts', () => {
  for (const confirmed of [false, undefined, 'true', 1, null]) {
    assert.throws(() => parseWebsiteInput({ ...valid, confirmed }), /allowed to test/, String(confirmed))
  }
})
