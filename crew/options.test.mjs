import test from 'node:test'
import assert from 'node:assert/strict'
import { parseOptions } from './options.mjs'

test('publishing is off unless --publish is given, and the new timings are read as durations', () => {
  assert.equal(parseOptions(['--id', 'a']).publish, undefined)
  assert.deepEqual(parseOptions(['--id', 'a', '--publish', '--sonar-wait', '5m', '--sonar-poll', '15s', '--tirion-reconnect-wait', '2s']), {
    id: 'a', resume: false, publish: true, sonarWaitMs: 300_000, sonarPollMs: 15_000, tirionReconnectWaitMs: 2000
  })
})

test('the Tirion call limit is a whole number from 0 up, never silently ignored', () => {
  assert.equal(parseOptions(['--max-tirion-calls', '0']).maxTirionCalls, 0)
  assert.equal(parseOptions(['--max-tirion-calls', '4']).maxTirionCalls, 4)
  for (const bad of ['abc', '', '-1', '2.5']) assert.throws(() => parseOptions([`--max-tirion-calls=${bad}`]), /--max-tirion-calls must be a whole number from 0 to/, bad)
})

test('an unreadable duration is refused with a message that shows what to write', () => {
  assert.throws(() => parseOptions(['--sonar-wait', 'soon']), /Cannot read the duration "soon"/)
})
