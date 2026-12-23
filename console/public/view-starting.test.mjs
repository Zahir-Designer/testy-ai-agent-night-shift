import test, { mock } from 'node:test'
import assert from 'node:assert/strict'

// The views build elements through dom.js, which needs `document`; a small stand-in keeps the text and the buttons visible.
function fakeElement(tag) {
  return {
    tag,
    attributes: {},
    children: [],
    className: '',
    style: { setProperty() {} },
    setAttribute(name, value) { this.attributes[name] = value },
    addEventListener() {},
    append(...items) { this.children.push(...items) },
    replaceChildren(...items) { this.children = items },
    querySelector: () => null,
    get firstChild() { return this.children[0] }
  }
}
globalThis.document = { activeElement: null, body: fakeElement('body'), getElementById: () => null, createElement: fakeElement }
globalThis.location = { hash: '' }

const textOf = node => (typeof node === 'string' ? node : (node.children ?? []).map(textOf).join(' '))
const idsOf = node => (typeof node === 'string' ? [] : [node.attributes?.id, ...(node.children ?? []).flatMap(idsOf)].filter(Boolean))

const STARTING = { starting: true, live: null, morning: null }
const SENTENCE = 'This takes a few seconds. The five agents appear here by themselves.'
const LIVE = { id: 'night', title: 'Night shift', startedAt: '2026-12-23T03:00:00Z', status: 'finished', activity: 'The shift is finished.', round: null, stages: [], elapsed: { workingMs: 0, budgetMs: 0, downtimeMs: 0 }, publishing: true, log: [] }

// Answers the console's JSON API with the given answers in turn (the last one repeats) and counts the questions.
function answerWith(...answers) {
  const asked = []
  globalThis.fetch = async path => {
    asked.push(path)
    const body = answers[Math.min(asked.length, answers.length) - 1]
    return { ok: true, json: async () => body }
  }
  return asked
}

const settle = () => new Promise(done => setImmediate(done))

async function later(ms) {
  mock.timers.tick(ms)
  await settle()
}

const { liveView } = await import('./view-live.js')
const { morningView } = await import('./view-morning.js')

test('the live page says the shift is starting, keeps asking, and draws the shift when it appears', async () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  const asked = answerWith(STARTING, STARTING, { starting: false, live: LIVE, morning: null })
  const root = fakeElement('main')
  const stop = liveView(root, ['night'])
  try {
    await settle()
    assert.match(textOf(root), /The shift is starting/)
    assert.ok(textOf(root).includes(SENTENCE))
    assert.ok(idsOf(root).includes('stop'), 'the usual stop button is there')
    await later(2000)
    assert.equal(asked.length, 2, 'it asked again')
    assert.match(textOf(root), /The shift is starting/)
    await later(2000)
    assert.equal(asked.length, 3)
    assert.doesNotMatch(textOf(root), /The shift is starting/)
    assert.match(textOf(root), /Night shift/)
  } finally {
    stop()
    mock.timers.reset()
  }
})

test('the live page shows the real error again when the shift program ends before it writes anything', async () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  let calls = 0
  globalThis.fetch = async () => (++calls === 1
    ? { ok: true, json: async () => STARTING }
    : { ok: false, status: 404, json: async () => ({ error: 'There is no such shift.' }) })
  const root = fakeElement('main')
  const stop = liveView(root, ['night'])
  try {
    await settle()
    assert.match(textOf(root), /The shift is starting/)
    await later(2000)
    assert.match(textOf(root), /TESTY could not load this screen/)
    assert.match(textOf(root), /There is no such shift\./)
  } finally {
    stop()
    mock.timers.reset()
  }
})

test('the morning report of a shift that is starting says so instead of showing an error', async () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  const asked = answerWith(STARTING)
  const root = fakeElement('main')
  const stop = morningView(root, ['night'])
  try {
    await settle()
    assert.match(textOf(root), /The shift is starting/)
    assert.ok(textOf(root).includes(SENTENCE))
    assert.doesNotMatch(textOf(root), /could not load/)
    await later(5000)
    assert.equal(asked.length, 2, 'it keeps asking')
  } finally {
    stop()
    mock.timers.reset()
  }
})
