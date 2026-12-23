import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { NOW, savedShift, stamp } from './shift-fixture.mjs'
import { buildMorningReport } from './morning.mjs'
import { readShift } from './shift-state.mjs'
import { startConsole } from './test-support/harness.mjs'

const answer = (site, id, body) => site.call('POST', `/api/shifts/${id}/answers`, body)
const morning = async (site, id) => (await site.call('GET', `/api/shifts/${id}`)).json().morning

test('an answer is saved by itself and returned with the morning report', async () => {
  const site = await startConsole()
  try {
    savedShift(site.runsDir, 'night', { status: 'finished' })
    assert.deepEqual((await morning(site, 'night')).answers, {})
    const saved = await answer(site, 'night', { problem: 'shared-claim', answer: 'correct' })
    assert.equal(saved.status, 200)
    assert.deepEqual(saved.json().answers, { 'shared-claim': 'correct' })
    await answer(site, 'night', { problem: 'app-bug', answer: 'false-alarm' })
    await answer(site, 'night', { problem: 'shared-claim', answer: 'later' })
    assert.deepEqual((await morning(site, 'night')).answers, { 'shared-claim': 'later', 'app-bug': 'false-alarm' })
    assert.deepEqual(JSON.parse(readFileSync(join(site.runsDir, 'night', 'answers.json'), 'utf8')), { 'shared-claim': 'later', 'app-bug': 'false-alarm' })
  } finally { await site.close() }
})

test('null clears an answer', async () => {
  const site = await startConsole()
  try {
    savedShift(site.runsDir, 'night', { status: 'finished' })
    await answer(site, 'night', { problem: 'shared-claim', answer: 'correct' })
    assert.equal((await answer(site, 'night', { problem: 'shared-claim', answer: null })).status, 200)
    assert.deepEqual((await morning(site, 'night')).answers, {})
  } finally { await site.close() }
})

test('an unknown problem, an unknown answer, a missing answer or an extra field is refused, and nothing is saved', async () => {
  const site = await startConsole()
  try {
    savedShift(site.runsDir, 'night', { status: 'finished' })
    const bad = [
      { problem: 'nothing', answer: 'correct' }, { problem: '../x', answer: 'correct' }, { problem: 5, answer: 'correct' }, { answer: 'correct' },
      { problem: 'app-bug', answer: 'maybe' }, { problem: 'app-bug', answer: 3 }, { problem: 'app-bug' }, { problem: 'app-bug', answer: 'later', note: 'x' }
    ]
    for (const body of bad) assert.equal((await answer(site, 'night', body)).status, 400, JSON.stringify(body))
    assert.deepEqual((await morning(site, 'night')).answers, {})
    assert.equal((await answer(site, 'missing', { problem: 'app-bug', answer: 'later' })).status, 404)
    assert.equal((await answer(site, '..%2f..', { problem: 'app-bug', answer: 'later' })).status, 404)
  } finally { await site.close() }
})

test('an answer is an opinion: counts, verdicts, the summary and the report file stay as measured', async () => {
  const site = await startConsole()
  try {
    const store = savedShift(site.runsDir, 'night', { status: 'finished', patrols: [{ n: 1, startedAt: stamp(20), endedAt: stamp(10) }] })
    store.writeJson('steps/p001/investigator/app-bug.json', { value: { cause: 'app-bug', reason: 'Reject did nothing.', counts: [{ setup: 'alone', test: 'reject', attempts: 6, passed: 0, failed: 6 }], round: 1 } })
    store.writeText('morning-report.md', '# Morning report\n\n## What needs you\n1. app-bug.spec.mjs: look at the app.\n')
    const without = buildMorningReport(readShift(site.runsDir, 'night'), NOW)
    await answer(site, 'night', { problem: 'app-bug', answer: 'false-alarm' })
    const { answers, ...rest } = buildMorningReport(readShift(site.runsDir, 'night'), NOW)
    const { answers: none, ...before } = without
    assert.deepEqual(answers, { 'app-bug': 'false-alarm' })
    assert.deepEqual(rest, before)
    assert.equal(store.readText('morning-report.md').includes('false-alarm'), false)
  } finally { await site.close() }
})

test('a damaged answers file shows no answers instead of breaking the report', async () => {
  const site = await startConsole()
  try {
    const store = savedShift(site.runsDir, 'night', { status: 'finished' })
    store.writeJson('answers.json', { 'shared-claim': 'correct', 'app-bug': 'maybe', nothing: 'later' })
    assert.deepEqual((await morning(site, 'night')).answers, { 'shared-claim': 'correct' })
    store.writeText('answers.json', '{ not json')
    assert.deepEqual((await morning(site, 'night')).answers, {})
  } finally { await site.close() }
})
