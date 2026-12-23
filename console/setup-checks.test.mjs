import test from 'node:test'
import assert from 'node:assert/strict'
import { createSetupChecks } from './setup-checks.mjs'

// The crew check is replaced by one that only asks the Tirion question, so each test counts real asks.
function world(answers) {
  const asked = []
  const clock = { at: 0 }
  const setup = createSetupChecks({
    env: {},
    now: () => clock.at,
    memoryMs: 1000,
    check: async ({ tirionSignIn }) => [await tirionSignIn({ bin: '/fake/tirion' })],
    askTirion: async ({ settings }) => {
      asked.push(settings.bin)
      return answers[Math.min(asked.length, answers.length) - 1]
    }
  })
  return { setup, asked, clock }
}

const SIGNED_IN = { answering: true, message: 'signed in and answering' }
const SIGNED_OUT = { answering: false, kind: 'sign-in', step: 'sign in to Tirion again' }

test('refreshing the page does not ask Tirion again', async () => {
  const { setup, asked } = world([SIGNED_IN])
  for (let refresh = 0; refresh < 3; refresh++) assert.deepEqual(await setup.run(), [SIGNED_IN])
  assert.equal(asked.length, 1)
})

test('two refreshes at the same moment share one question', async () => {
  const { setup, asked } = world([SIGNED_IN])
  await Promise.all([setup.run(), setup.run()])
  assert.equal(asked.length, 1)
})

test('"Check again" asks afresh, and so does an answer that has become old', async () => {
  const { setup, asked, clock } = world([SIGNED_OUT, SIGNED_IN])
  assert.deepEqual(await setup.run(), [SIGNED_OUT])
  assert.deepEqual(await setup.run({ fresh: true }), [SIGNED_IN], 'a person who has just signed in sees it at once')
  assert.equal(asked.length, 2)
  clock.at = 1000
  await setup.run()
  assert.equal(asked.length, 3)
})

test('a question that could not even be asked is not remembered', async () => {
  let attempts = 0
  const setup = createSetupChecks({
    env: {},
    check: async ({ tirionSignIn }) => tirionSignIn({}),
    askTirion: async () => {
      attempts++
      if (attempts === 1) throw new Error('no temporary folder')
      return SIGNED_IN
    }
  })
  await assert.rejects(setup.run(), /no temporary folder/)
  assert.equal(await setup.run(), SIGNED_IN)
})
