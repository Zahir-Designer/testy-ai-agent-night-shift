import test from 'node:test'
import assert from 'node:assert/strict'
import { toolState } from './overview-tools.js'

const checks = [
  { name: 'Node', ready: true, message: 'v22.18.0' },
  { name: 'Tirion', ready: false, message: 'Step: sign in' },
  { name: 'GitHub', ready: false, optional: true, message: 'Step: run gh auth login' },
  { name: 'Chrome', ready: true, message: 'installed' }
]

test('Omega and Playwright are Included, whatever the check says, and never Connected', () => {
  for (const state of [null, [], checks]) {
    assert.equal(toolState({ name: 'Omega', included: true }, state).text, 'Included')
    assert.equal(toolState({ name: 'Playwright', included: true }, state).text, 'Included')
  }
})

test('a tool that passed its check is Connected, and Node is shown too, with no explanation', () => {
  assert.deepEqual(toolState({ check: 'Node' }, checks), { text: 'Connected', kind: 'good', note: '' })
  assert.deepEqual(toolState({ check: 'Chrome' }, checks), { text: 'Connected', kind: 'good', note: '' })
})

test('a tool that needs a step says so with the step, and an optional one is only not set up', () => {
  assert.deepEqual(toolState({ check: 'Tirion' }, checks), { text: 'Needs a step', kind: 'bad', note: 'Step: sign in' })
  assert.deepEqual(toolState({ check: 'GitHub' }, checks), { text: 'Not set up', kind: 'unsure', note: 'Step: run gh auth login' })
})

test('while the answer is on its way a tool is Checking, and without an answer it is Not checked', () => {
  assert.equal(toolState({ check: 'Tirion' }, null).text, 'Checking')
  assert.equal(toolState({ check: 'Tirion' }, []).text, 'Not checked')
  assert.equal(toolState({ check: 'SonarQube' }, checks).text, 'Not checked')
})
