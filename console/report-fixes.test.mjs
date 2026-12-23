import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { buildReportPage } from './report-page.mjs'
import { renderShiftReport } from './report-input.mjs'
import { loadReportAssets } from './report-assets.mjs'
import { readShift } from './shift-state.mjs'

const T0 = '2026-12-23T05:36:50.033Z'
const SESSION = { n: 1, startedAt: T0, lastBeat: '2026-12-23T06:00:00.000Z', endedAt: '2026-12-23T06:00:05.000Z', endReason: 'finished' }
const ICON = name => `<path d="${name}"/>`
const ASSETS = { interFont: 'AAAA', monoFont: 'BBBB', sunrise: { grey: 'g', accent: 'a' }, icons: { 'bug-bold': ICON('M1,1'), 'check-bold': ICON('M2,2'), 'x-bold': ICON('M3,3'), question: ICON('M4,4'), 'moon-stars': ICON('M9,9') } }

const patch = (extra = {}) => ({ id: 'c1', file: 'sample/a.spec.mjs', added: 1, removed: 1, verdict: 'verified', reasons: [], fixedRuns: { passed: 20, total: 20 }, brokenAppCaught: { caught: 3, total: 3 }, ...extra })
const problem = (extra = {}) => ({
  id: 'shared-claim', file: 'shared-claim.spec.mjs', measured: true, cause: 'shared-data', plain: 'plain words', reason: 'it failed', rounds: [1, 2],
  counts: [{ setup: 'together', test: 'reject moves a claim', attempts: 4, passed: 0, failed: 4 }], cleanRunChance: { before: { runs: 4, clean: 0 } },
  patch: patch(), pullRequest: { url: 'https://github.com/example/app/pull/1', number: 1 }, sonar: { status: 'passed' }, need: null, ...extra
})
const morning = (problems, extra = {}) => ({ roundsFinished: 3, problems, generalNeeds: [], wentWrong: [], time: { workingMs: 5_400_000 }, ...extra })
const page = (problems, extra = {}) => buildReportPage({ morning: morning(problems), log: '', sessions: [SESSION], status: 'finished', assets: ASSETS, timeZone: 'UTC', ...extra })
const summaryOf = html => /<section class="sum">(.*?)<\/section>/.exec(html)[1]

test('the moon beside TESTY is the moon-stars icon file, loaded like the other icons', () => {
  assert.ok(page([problem()]).includes('<div class="top"><strong><svg class="i" aria-hidden="true" fill="currentColor" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><path d="M9,9"/></svg>TESTY</strong>'))
  const file = readFileSync(fileURLToPath(new URL('./public/icons/moon-stars.svg', import.meta.url)), 'utf8')
  const drawn = /<path d="([^"]+)"/.exec(file)[1]
  assert.equal(loadReportAssets().icons['moon-stars'], `<path d="${drawn}"/>`)
  const html = buildReportPage({ morning: morning([]), sessions: [SESSION], timeZone: 'UTC' })
  assert.ok(html.includes(`<strong><svg class="i" aria-hidden="true" fill="currentColor" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><path d="${drawn}"/></svg>TESTY</strong>`))
})

test('the four numbers at the top are the approved ones, and Tests run adds up every row of every problem', () => {
  const two = problem({ counts: [{ setup: 'alone', test: 'a', attempts: 4, passed: 0, failed: 4 }, { setup: 'together', test: 'a', attempts: 6, passed: 0, failed: 6 }] })
  const other = problem({ id: 'early-check', cause: 'early-check', patch: null, counts: [{ setup: 'alone', test: 'b', attempts: 1_200, passed: 1_000, failed: 200 }] })
  const labels = [...summaryOf(page([two, other])).matchAll(/<span>(.*?)<\/span><b>(.*?)<\/b>/g)].map(match => [match[1], match[2]])
  assert.deepEqual(labels, [['Worked alone', '1 h 30 min'], ['Tests run', '1,210'], ['Repaired and proved', '1'], ['Merged without you', '0']])
  assert.ok(page([two]).includes('It finished 3 rounds.'), 'the rounds stay in the sentence under the headline')
  assert.ok(!summaryOf(page([two])).includes('Rounds finished'))
  assert.ok(summaryOf(page([], { morning: morning([]) })).includes('<span>Tests run</span><b>not recorded</b>'))
})

test('the real shift night-1 shows 1,188 tests run and 0 merged', () => {
  const runs = fileURLToPath(new URL('../runs', import.meta.url))
  const html = renderShiftReport(readShift(runs, 'night-1'), { now: Date.parse('2026-12-24T00:00:00Z'), timeZone: 'Asia/Kolkata' })
  const labels = [...summaryOf(html).matchAll(/<span>(.*?)<\/span><b>(.*?)<\/b>/g)].map(match => [match[1], match[2]])
  assert.deepEqual(labels, [['Worked alone', '6 h 30 min'], ['Tests run', '1,188'], ['Repaired and proved', '2'], ['Merged without you', '0']])
})

test('the note about the order of the proof runs shows only when some proof runs failed', () => {
  const NOTE = 'The order of the proof runs was not recorded'
  assert.ok(!page([problem()]).includes(NOTE), 'all 20 of 20 passed')
  assert.ok(page([problem({ patch: patch({ fixedRuns: { passed: 18, total: 20 } }) })]).includes(NOTE))
  assert.ok(!page([problem({ patch: null })]).includes(NOTE), 'no proof at all')
})

test('Why it failed puts the name of a measured test in quotation marks when the sentence starts with it', () => {
  const why = html => /<dt>Why it failed<\/dt><dd>(.*?)<\/dd>/.exec(html)[1]
  assert.equal(why(page([problem({ reason: 'reject moves a claim failed in every attempt.' })])), '&quot;reject moves a claim&quot; failed in every attempt.')
  assert.equal(why(page([problem({ reason: 'Together, "reject moves a claim" failed.' })])), 'Together, &quot;reject moves a claim&quot; failed.')
  assert.equal(why(page([problem({ reason: 'reject moves a claimant failed.' })])), 'reject moves a claimant failed.')
  assert.equal(why(page([problem({ reason: '"reject moves a claim" failed.' })])), '&quot;reject moves a claim&quot; failed.')
  assert.equal(why(page([problem({ reason: 'it failed' })])), 'it failed')
})
