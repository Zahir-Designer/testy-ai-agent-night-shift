import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { buildReportPage, REPORT_CONTENT_POLICY, stopsOf } from './report-page.mjs'
import { renderShiftReport } from './report-input.mjs'
import { readShift } from './shift-state.mjs'

const T0 = '2026-12-23T05:36:50.033Z'
const SESSION = { n: 1, startedAt: T0, lastBeat: '2026-12-23T06:00:00.000Z', endedAt: '2026-12-23T06:00:05.000Z', endReason: 'finished' }
const PR = 'https://github.com/example/app/pull/1'
const ASSETS = { interFont: 'AAAA', monoFont: 'BBBB', sunrise: { grey: 'grey layer', accent: 'accent layer' }, icons: { 'bug-bold': '<path d="M1,1"/>', 'check-bold': '<path d="M2,2"/>', 'x-bold': '<path d="M3,3"/>', question: '<path d="M4,4"/>' } }

const patch = (extra = {}) => ({ id: 'c1', file: 'sample/a.spec.mjs', added: 1, removed: 1, verdict: 'verified', reasons: [], fixedRuns: { passed: 20, total: 20 }, brokenAppCaught: { caught: 3, total: 3 }, ...extra })
const problem = (extra = {}) => ({
  id: 'shared-claim', file: 'shared-claim.spec.mjs', measured: true, cause: 'shared-data', plain: 'plain words', reason: 'it failed', rounds: [1, 2],
  counts: [{ setup: 'together', test: 't', attempts: 4, passed: 0, failed: 4 }], cleanRunChance: { before: { runs: 4, clean: 0 } },
  patch: patch(), pullRequest: { url: PR, number: 1 }, sonar: { status: 'passed' }, need: null, ...extra
})
const bug = (extra = {}) => problem({ id: 'app-bug', file: 'app-bug.spec.mjs', cause: 'app-bug', patch: null, pullRequest: null, need: 'Fix the app (`demo/server.mjs`).', ...extra })
const early = (extra = {}) => problem({ id: 'early-check', file: 'early-check.spec.mjs', cause: 'early-check', patch: patch({ id: 'c2' }), pullRequest: { url: 'https://github.com/example/app/pull/2', number: 2 }, ...extra })

const morning = (problems, extra = {}) => ({ roundsFinished: 3, problems, generalNeeds: [], wentWrong: [], sampleNote: 'Sample faults are on purpose.', time: { workingMs: 5_400_000 }, ...extra })

// Log lines for runs of one test file's whole-file runs, in the order given: true passes.
function runLines(id, outcomes, start = Date.parse(T0)) {
  return outcomes.map((ok, index) => `${new Date(start + index * 1000).toISOString()} [Investigator] ${id} together seed ${index + 1}: ${ok ? 2 : 1}/2 passed`).join('\n')
}

const page = (problems, extra = {}) => buildReportPage({ morning: morning(problems), log: '', sessions: [SESSION], status: 'finished', assets: ASSETS, timeZone: 'UTC', ...extra })
const headlineOf = html => /<h1>(.*?)<\/h1>/.exec(html)[1]
const textOf = html => html.replace(/<style>[\s\S]*?<\/style>/, '').replace(/<pre>[\s\S]*?<\/pre>/g, '')

test('the content policy is exactly the one for this page', () => {
  assert.equal(REPORT_CONTENT_POLICY, "default-src 'none'; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
})

test('the headline is made from the counts: zero, one and many', () => {
  assert.equal(headlineOf(page([problem(), early(), bug()])), 'Two tests repaired. One bug needs you.')
  assert.equal(headlineOf(page([problem(), bug({ id: 'x' }), bug({ id: 'y' })])), 'One test repaired. Two bugs need you.')
  assert.equal(headlineOf(page([problem()])), 'One test repaired. Nothing else needs you.')
  const quiet = problem({ cause: 'inconclusive', patch: null, counts: [{ setup: 'alone', test: 't', attempts: 6, passed: 6, failed: 0 }] })
  assert.equal(headlineOf(page([quiet])), 'Nothing failed tonight.')
  assert.equal(headlineOf(page([{ measured: false, id: 'app-bug' }])), 'Nothing has been measured yet.')
})

test('an app bug is never called repaired, and neither is a repair that was not verified', () => {
  const html = page([bug({ patch: patch({ verdict: 'verified' }) })])
  assert.equal(headlineOf(html), 'One bug needs you.')
  assert.ok(!html.includes('class="good">Repaired and proved'))
  const turnedDown = page([problem({ patch: patch({ verdict: 'rejected', reasons: ['It broke another test.'] }) })])
  assert.ok(!headlineOf(turnedDown).includes('repaired'))
  assert.ok(!turnedDown.includes('class="good">Repaired and proved'))
  assert.ok(turnedDown.includes('Repair turned down'))
  const unproved = page([problem({ patch: patch({ verdict: 'not-verified', fixedRuns: null, brokenAppCaught: null }) })])
  assert.ok(!headlineOf(unproved).includes('repaired'))
  assert.ok(!unproved.includes('class="good">Repaired and proved'))
})

test('the five parts come in their order, and the first says plainly when nothing is left', () => {
  const html = page([problem({ cause: 'inconclusive', patch: null, counts: [] })], { morning: morning([]) })
  const marks = [...html.matchAll(/<b>0(\d)<\/b> \/ 05 \]<span>(.*?)<\/span>/g)].map(match => [match[1], match[2]])
  assert.deepEqual(marks, [['1', 'What needs you'], ['2', 'What TESTY found'], ['3', 'How the shift went'], ['4', 'Good to know'], ['5', 'For developers: the exact changes']])
  assert.ok(html.includes('Nothing has been measured yet, so there is nothing for you to do.'))
  const none = page([problem({ cause: 'inconclusive', patch: null, counts: [{ setup: 'alone', test: 't', attempts: 6, passed: 6, failed: 0 }] })])
  assert.ok(none.includes('Nothing is left for you to do.'))
  assert.ok(none.includes('TESTY found nothing wrong with the tests it checked.'))
})

test('what needs you lists app bugs first, then repairs to review, then tests TESTY is unsure about', () => {
  const unsure = problem({ id: 'early-check', file: 'early-check.spec.mjs', cause: 'inconclusive', patch: null, counts: [{ setup: 'alone', test: 't', attempts: 6, passed: 3, failed: 3 }] })
  const html = page([unsure, problem(), bug()])
  const titles = [...html.matchAll(/<li><i>\d<\/i><div><strong>(.*?)<\/strong>/g)].map(match => match[1])
  assert.deepEqual(titles, ['Fix the bug in the app', 'Review the repair', 'Take a closer look'])
  assert.equal(headlineOf(html), 'One test repaired. One bug needs you. One test needs a closer look.')
})

test('a shift with a restart says how often TESTY was stopped and for how long, and is never called uninterrupted', () => {
  const sessions = [
    { n: 1, startedAt: T0, lastBeat: '2026-12-23T06:00:00.000Z', endedAt: '2026-12-23T06:00:00.000Z', endReason: 'interrupted' },
    { n: 2, startedAt: '2026-12-23T06:30:00.000Z', lastBeat: '2026-12-23T07:00:00.000Z', endedAt: '2026-12-23T07:00:00.000Z', endReason: 'finished' }
  ]
  const log = [
    `${T0} [Shift       ] Session 1 started`,
    '2026-12-23T06:30:00.000Z [Shift       ] Session 2 started after an earlier session that was interrupted at 2026-12-23T06:00:00.000Z',
    '2026-12-23T07:00:00.000Z [Shift       ] Session 2 ended: finished'
  ].join('\n')
  const html = textOf(page([problem()], { sessions, log }))
  assert.ok(html.includes('TESTY was stopped once.'))
  assert.ok(html.includes('It was off for 30 min 00 s in all'))
  assert.ok(html.includes('TESTY started again'))
  assert.ok(html.includes('It had been cut off at 6:00 am.'))
  assert.ok(!/uninterrupted/i.test(html))
  assert.ok(!html.includes('<b>Nothing went wrong.</b>'))
  assert.deepEqual(stopsOf(sessions, 'finished'), { stops: 1, restarts: 1, downtimeMs: 1_800_000 })
})

test('a shift that is still running says so and shows no end time', () => {
  const running = [{ n: 1, startedAt: T0, lastBeat: '2026-12-23T06:00:00.000Z' }]
  const html = page([problem()], { sessions: running, status: 'running' })
  assert.ok(textOf(html).includes('still running'))
  assert.ok(textOf(html).includes('The shift is still running.'))
  assert.equal(stopsOf(running, 'running').stops, 0)
  assert.equal(headlineOf(page([], { sessions: running, status: 'running' })), 'Nothing has been measured yet.')
})

test('a shift with no findings still gives all five parts', () => {
  const html = page([], { morning: morning([]) })
  assert.equal(headlineOf(html), 'Nothing has been measured yet.')
  assert.ok(html.includes('No test has been measured yet.'))
  assert.ok(html.includes('No code was changed.'))
  assert.equal([...html.matchAll(/class="mark"/g)].length, 5)
})

test('a missing number is said to be not recorded, and nothing is guessed', () => {
  const html = textOf(page([problem({ patch: patch({ fixedRuns: null, brokenAppCaught: null, added: null, removed: null }), cleanRunChance: null })], { sessions: [], morning: morning([problem({ patch: patch({ fixedRuns: null, added: null }), cleanRunChance: null })], { roundsFinished: undefined, time: {} }) }))
  assert.ok(html.includes('not recorded'))
  assert.ok(!html.includes('NaN') && !html.includes('undefined') && !html.includes('null'))
})

test('times are shown in the time zone given, and the zone is named', () => {
  const log = `${T0} [Shift       ] Session 1 started`
  const india = textOf(page([problem()], { timeZone: 'Asia/Kolkata', log }))
  assert.ok(india.includes('11:06 am'))
  assert.ok(india.includes('Times are in India Standard Time.'))
  const utc = textOf(page([problem()], { timeZone: 'UTC', log }))
  assert.ok(utc.includes('5:36 am'))
  assert.ok(/Times are in (Coordinated Universal Time|UTC)\./.test(utc))
})

test('hostile text in every value is escaped, links are only for real https addresses, and no path or .env value shows', () => {
  const evil = '<script>alert(1)</script><img src=x onerror=alert(2)>"\'&'
  const root = '/Users/someone/project'
  const hostile = {
    id: 'x"><b>', file: `${evil}.spec.mjs`, cause: 'strange-cause', plain: evil, reason: `${evil} ${root}/secrets.txt /etc/passwd`, rounds: [1],
    counts: [{ setup: 'alone', test: evil, attempts: 2, passed: 0, failed: 2 }], cleanRunChance: { before: { runs: 2, clean: 0 } },
    patch: patch({ id: 'p', file: `${root}/sample/${evil}.mjs`, reasons: [evil] }),
    pullRequest: { url: 'javascript:alert(1)', number: evil }, need: `${evil} \`${evil}\``
  }
  const html = buildReportPage({
    morning: morning([{ ...hostile, measured: true }], { generalNeeds: [evil], wentWrong: [`${evil} ${root}/x /Users/other/.ssh/id_rsa OPENAI_API_KEY=sk-secret-value-123`], sampleNote: evil }),
    log: `${T0} [Investigator] strange-cause: strange. ${evil}\n${T0} [Gatekeeper  ] SonarQube for pull request #1: passed. ${evil}`,
    sessions: [SESSION], status: 'finished', assets: ASSETS, timeZone: 'UTC', projectRoot: root, hide: ['sk-secret-value-123'],
    diffs: { p: `@@ -1 +1 @@\n-${evil}\n+${evil} ${root}/file` }, includeAnswers: true, answers: { 'x"><b>': evil }
  })
  assert.ok(!html.includes('<script'))
  assert.ok(!/<img/i.test(html))
  assert.ok(!html.includes('onerror=alert(2)>'))
  assert.ok(html.includes('&lt;script&gt;'))
  assert.ok(!html.includes('javascript:'))
  assert.ok(!html.includes('<a '), 'no link for an address that is not https')
  assert.ok(!html.includes('/Users/'))
  assert.ok(!html.includes('/etc/passwd'))
  assert.ok(!html.includes('sk-secret-value-123'))
  assert.ok(!html.includes('<b>"'))
})

test('a link needs a real https address with no user name or password', () => {
  for (const url of ['http://example.com/pr/1', 'ftp://example.com', '//example.com', 'https://user:pass@example.com/x', 'https://localhost/x', 'not a url', 'data:text/html,hi', '']) {
    assert.ok(!page([problem({ pullRequest: { url, number: 1 } })]).includes('<a '), url)
  }
  assert.ok(page([problem({ pullRequest: { url: PR, number: 1 } })]).includes(`href="${PR}"`))
})

test('the page has no script, no outside address loaded and no link element', () => {
  const html = page([problem(), early(), bug()], { log: runLines('shared-claim', [false, true]) })
  assert.ok(!/<script/i.test(html))
  assert.ok(!/<link\b/i.test(html))
  assert.ok(!/<iframe|<object|<embed|<form|<base\b/i.test(html))
  assert.ok(!/\ssrc=/i.test(html))
  assert.ok(!/@import/.test(html))
  for (const [, address] of html.matchAll(/url\(([^)]*)\)/g)) assert.ok(address.startsWith('data:'), address)
  const addresses = [...html.matchAll(/https?:\/\/[^\s"'<>)]+/g)].map(match => match[0])
  const allowed = [...html.matchAll(/href="(https:\/\/[^"]+)"/g)].map(match => match[1])
  for (const address of addresses) assert.ok(allowed.includes(address) || address === 'http://www.w3.org/2000/svg', address)
})

test('both fonts, the picture and the icons are inside the page', () => {
  const html = page([problem()])
  assert.ok(html.includes('url(data:font/woff2;base64,AAAA)'))
  assert.ok(html.includes('url(data:font/woff2;base64,BBBB)'))
  assert.ok(html.includes('<pre>grey layer</pre><pre>accent layer</pre>'))
  assert.ok(html.includes('role="img" aria-label="A sunrise'))
  assert.ok(html.includes('d="M2,2"'))
})

const barsIn = (html, label) => {
  const svg = new RegExp(`<svg class="bars"[^>]*aria-label="${label}[^"]*">(.*?)</svg>`).exec(html)
  assert.ok(svg, `no bars for ${label}`)
  return { classes: [...svg[1].matchAll(/<rect class="(f|p)"/g)].map(match => match[1]), heights: [...svg[1].matchAll(/height="(\d+)"/g)].map(match => Number(match[1])), label: /aria-label="([^"]*)"/.exec(svg[0])[1] }
}

test('the bars follow the log: one for each real run, in order, tall for a failure and short for a pass', () => {
  const outcomes = [true, false, false, true, false, false, false, true]
  const html = page([problem({ patch: null, cleanRunChance: null })], { log: `${runLines('early-check', [true, true])}\n${runLines('shared-claim', outcomes)}\n${runLines('app-bug', [false])}` })
  const { classes, heights, label } = barsIn(html, 'Now')
  assert.deepEqual(classes, outcomes.map(ok => (ok ? 'p' : 'f')))
  assert.deepEqual(heights, outcomes.map(ok => (ok ? 10 : 36)))
  assert.match(label, /Now: 3 of 8 runs passed/)
  assert.ok(html.includes('<b>3 of 8 passed</b>'))
})

test('before and after use the same scale, with a count in text and an aria-label for each', () => {
  const html = page([problem()], { log: runLines('shared-claim', [false, false, false, true]) })
  const before = barsIn(html, 'Before')
  const after = barsIn(html, 'After')
  assert.deepEqual(before.classes, ['f', 'f', 'f', 'p'])
  assert.equal(after.classes.length, 20)
  assert.ok(after.classes.every(kind => kind === 'p'))
  assert.match(after.label, /After: 20 of 20 runs passed/)
  const widths = [...html.matchAll(/<rect class="[fp]" x="[\d.]+" y="\d+" width="([\d.]+)"/g)].map(match => match[1])
  assert.equal(new Set(widths).size, 1, 'one width for every bar of both strips')
  assert.ok(html.includes('<b>20 of 20 passed</b>'))
})

test('with more than 240 runs neighbours are grouped, and the page says how many runs one bar stands for', () => {
  const outcomes = Array.from({ length: 500 }, (_, index) => index % 50 !== 7)
  const html = page([problem({ patch: null, cleanRunChance: null })], { log: runLines('shared-claim', outcomes) })
  const { classes, label } = barsIn(html, 'Now')
  assert.equal(classes.length, 167)
  assert.ok(classes.length <= 240)
  assert.match(label, /Each bar stands for 3 runs/)
  assert.ok(html.includes('Each bar stands for 3 neighbouring runs.'))
  assert.equal(classes.filter(kind => kind === 'f').length, 10, 'a bar is orange when any run in it failed')
  assert.ok(html.includes('<b>490 of 500 passed</b>'))
  const exactly = page([problem({ patch: null, cleanRunChance: null })], { log: runLines('shared-claim', Array.from({ length: 240 }, () => true)) })
  assert.equal(barsIn(exactly, 'Now').classes.length, 240)
  assert.ok(!exactly.includes('stands for'))
})

test('the exact code changes mark added and removed lines with + and - as well as colour', () => {
  const diff = 'diff --git a/a b/a\n--- a/a\n+++ b/a\n@@ -1,2 +1,2 @@\n keep\n-old line\n+new line\n'
  const html = page([problem()], { diffs: { c1: diff } })
  assert.ok(html.includes('<span class="same"> keep</span><span class="cut">-old line</span><span class="add">+new line</span>'))
  assert.ok(!html.includes('+++ b/a'))
  assert.ok(page([problem()]).includes('The exact lines were not recorded.'))
})

test('the person\'s answers appear only when asked for', () => {
  const answers = { 'shared-claim': 'correct' }
  const without = page([problem()], { answers, includeAnswers: false })
  assert.ok(!without.includes('Reviewer says'))
  const withAnswers = page([problem()], { answers, includeAnswers: true })
  assert.ok(withAnswers.includes('Reviewer says:</b> Correct'))
  assert.ok(page([problem()], { answers: { 'shared-claim': 'false-alarm' }, includeAnswers: true }).includes('Reviewer says:</b> False alarm'))
  assert.ok(!page([problem()], { answers: {}, includeAnswers: true }).includes('Reviewer says'))
})

test('an unknown cause falls back to the plain words of the result', () => {
  const html = page([problem({ cause: 'brand-new', plain: 'A sentence from the results.', patch: null, cleanRunChance: null })])
  assert.ok(html.includes('A sentence from the results.'))
  assert.ok(html.includes('A problem TESTY has no name for yet'))
})

test('the page printed on A4 never splits a finding or a moment', () => {
  const html = page([problem()])
  assert.ok(html.includes('@page{size:A4'))
  assert.ok(html.includes('.find{padding:36px 40px;break-inside:avoid}'))
  assert.ok(html.includes('.time li{display:grid;grid-template-columns:84px 1fr;gap:16px;padding:10px 0;break-inside:avoid}'))
  assert.ok(html.includes('.code{padding:24px 40px;break-inside:avoid}'))
})

// The real shift in runs/night-1/, read only.
const RUNS = fileURLToPath(new URL('../runs', import.meta.url))

test('the real shift night-1 reads as 6 h 30 min, 22 rounds and the counts of its own morning report', () => {
  const entry = readShift(RUNS, 'night-1')
  assert.ok(entry, 'runs/night-1 is saved')
  const markdown = readFileSync(`${RUNS}/night-1/morning-report.md`, 'utf8')
  assert.ok(markdown.includes('Unattended work: 6h 30m'))
  assert.ok(markdown.includes('Patrols finished: 22'))
  const html = renderShiftReport(entry, { now: Date.parse('2026-12-24T00:00:00Z'), timeZone: 'Asia/Kolkata' })
  const text = textOf(html)
  assert.ok(text.includes('6 h 30 min'))
  assert.ok(text.includes('It finished 22 rounds.'))
  assert.equal(headlineOf(html), 'Two tests repaired. One bug needs you.')
  // The same counts as the report written by the crew.
  assert.ok(markdown.includes('passed 0 of 132 attempts') && text.includes('<b>0 of 132 passed</b>'))
  assert.ok(markdown.includes('passed 75 of 132 attempts') && text.includes('<b>75 of 132 passed</b>'))
  assert.ok(markdown.includes('20 of 20 proof runs') && text.includes('<b>20 of 20 passed</b>'))
  assert.ok(text.includes('<span>Repaired and proved</span><b>2</b>'))
  assert.ok(text.includes('<span>Tests run</span><b>1,188</b>'))
  assert.ok(text.includes('<span>Merged without you</span><b>0</b></div></section>'))
  assert.ok(text.includes('href="https://github.com/Zahir-Designer/testy-ai-agent-night-shift/pull/1"'))
  assert.ok(text.includes('href="https://github.com/Zahir-Designer/testy-ai-agent-night-shift/pull/2"'))
  assert.ok(text.includes('Times are in India Standard Time.'))
  assert.ok(text.includes('<b>Nothing went wrong.</b>'))
  assert.ok(!/<script/i.test(html))
  // The bars match the log: one for each real run of the test, in the order they happened.
  const { classes } = barsIn(html, 'Now')
  assert.equal(classes.length, 132)
  assert.ok(classes.every(kind => kind === 'f'))
  const early = barsIn(html, 'Before: 75')
  assert.equal(early.classes.length, 132)
  assert.equal(early.classes.filter(kind => kind === 'p').length, 75)
  assert.ok(!html.includes('/Users/'))
})

test('the exact changes show code exactly, and still hide private folders and values', () => {
  const diff = '@@ -1,2 +1,4 @@\n+// One pending claim is created for the whole file and both tests use it.\n+await page.goto(\'/\')\n+const secret = \'sk-secret-value-123\' // /Users/other/.ssh/id_rsa\n+const copy = `${a}` /** doc */\n'
  const html = page([problem()], { diffs: { c1: diff }, hide: ['sk-secret-value-123'], projectRoot: '/Users/someone/project' })
  const changes = html.slice(html.indexOf('For developers: the exact changes'))
  assert.ok(changes.includes('<span class="add">+// One pending claim is created for the whole file and both tests use it.</span>'))
  assert.ok(changes.includes('<span class="add">+await page.goto(&#39;/&#39;)</span>'))
  assert.ok(changes.includes('`${a}` /** doc */'))
  assert.ok(changes.includes('<span class="add">+const secret = &#39;[hidden]&#39; // a folder outside the project</span>'))
  assert.ok(!html.includes('sk-secret-value-123') && !html.includes('/Users/'))
})

test('the real shift night-1 shows no hidden folder in its exact changes', () => {
  const html = renderShiftReport(readShift(RUNS, 'night-1'), { now: Date.parse('2026-12-24T00:00:00Z'), timeZone: 'UTC' })
  const changes = html.slice(html.indexOf('For developers: the exact changes'))
  assert.ok(changes.includes('<pre>'), 'the changes section shows code')
  assert.ok(!changes.includes('a folder outside the project'))
})
