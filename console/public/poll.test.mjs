import test from 'node:test'
import assert from 'node:assert/strict'
import { poll } from './poll.js'

// poll.js only touches `document` to keep keyboard focus; a bare one is enough here.
globalThis.document = { activeElement: null, getElementById: () => null }

const wait = ms => new Promise(done => setTimeout(done, ms))

async function untilTrue(look, what) {
  for (let waited = 0; waited < 2000; waited += 5) {
    if (look()) return
    await wait(5)
  }
  assert.fail(`Timed out waiting for ${what}`)
}

test('a failed load shows the real error and the next poll tries again', async () => {
  const drawn = []
  let calls = 0
  const stop = poll({
    load: async () => {
      calls++
      if (calls === 1) throw new Error('The console did not answer.')
      return { ok: true }
    },
    render: (data, error) => drawn.push(error ? `error: ${error.message}` : 'data'),
    keepGoing: () => false,
    intervalMs: 5
  })
  await untilTrue(() => drawn.length === 2, 'the second try')
  stop()
  assert.deepEqual(drawn, ['error: The console did not answer.', 'data'])
})

test('a screen that fails to draw does not end the polling or leave a rejection behind', async () => {
  const unhandled = []
  const listener = reason => unhandled.push(reason)
  process.on('unhandledRejection', listener)
  let calls = 0
  let draws = 0
  const stop = poll({
    load: async () => ++calls,
    render: () => {
      draws++
      throw new Error('cannot draw')
    },
    keepGoing: () => true,
    intervalMs: 5
  })
  try {
    await untilTrue(() => calls >= 3, 'three tries')
    await wait(20)
  } finally {
    stop()
    process.off('unhandledRejection', listener)
  }
  assert.ok(draws >= 3, 'every try still tried to draw')
  assert.deepEqual(unhandled, [])
})

test('polling stops when asked, and nothing is drawn afterwards', async () => {
  let draws = 0
  const stop = poll({ load: async () => ({}), render: () => { draws++ }, keepGoing: () => true, intervalMs: 5 })
  await untilTrue(() => draws === 1, 'the first draw')
  stop()
  const seen = draws
  await wait(30)
  assert.equal(draws, seen)
})
