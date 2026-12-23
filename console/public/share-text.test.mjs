import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanName, csvCell, escapeHtml, sharedLink } from './share-clean.js'
import { countWords, historyCsv, historyPage, historySummary, reportSummary } from './share-text.js'

const NOW = Date.parse('2026-12-23T10:00:00Z')
const OPTIONS = { now: NOW, timeZone: 'UTC' }
const HOSTILE = [
  '<script>alert(1)</script>',
  '"><img src=x onerror=alert(1)>',
  '=HYPERLINK("https://evil.example/?k=1","go")',
  '+1+1', '-2+3', '@SUM(A1)',
  'https://secret.example.com/private/page?token=abc123#frag',
  '/Users/sam/secret-project/tests/a.spec.mjs'
]
const row = (name, extra = {}) => ({ id: 'x', type: 'website', name, createdAt: '2026-12-22T23:10:00Z', detail: 'Passed 3 of 3 runs.', status: 'Steady pass', kind: 'good', ...extra })

test('a web address becomes the site name and a folder path becomes the folder name', () => {
  assert.equal(cleanName('https://secret.example.com/private/page?token=abc123#frag'), 'secret.example.com')
  assert.equal(cleanName('a.spec.mjs in /Users/sam/code/my-project'), 'a.spec.mjs in my-project')
  assert.equal(cleanName('Open https://shop.example/p?x=1 or http://a.test and/or /var/log/x'), 'Open shop.example or a.test and/or x')
  assert.equal(cleanName('C:\\Users\\me\\work\\app and ~/code/app'), 'app and app')
  assert.equal(cleanName('Passed 12/23 of 3 runs'), 'Passed 12/23 of 3 runs')
  assert.equal(cleanName(null), '')
})

test('a shared link is a real https address without its query', () => {
  assert.equal(sharedLink('https://github.com/a/b/pull/2?token=1#files'), 'https://github.com/a/b/pull/2')
  for (const bad of ['http://github.com/a', 'javascript:alert(1)', 'not a link', '', null]) assert.equal(sharedLink(bad), null)
})

test('the CSV quotes every value and defuses a formula', () => {
  assert.equal(csvCell('plain'), '"plain"')
  assert.equal(csvCell('say "hi", then\nleave'), '"say ""hi"", then\nleave"')
  for (const formula of ['=1+1', '+1', '-1', '@A1', '\t=1', '\r=1']) assert.equal(csvCell(formula), `"'${formula}"`)
  assert.equal(csvCell('a=b'), '"a=b"')
  assert.equal(csvCell(undefined), '""')
})

test('the history CSV has a heading, one quoted line per row, and nothing that runs or points to a folder', () => {
  const csv = historyCsv(HOSTILE.map(name => row(name, { status: name, detail: name })), OPTIONS)
  const lines = csv.replace('\ufeff', '').split('\r\n')
  assert.equal(lines[0], '"Name","Type","Date","Details","Result"')
  assert.equal(lines.length, HOSTILE.length + 1)
  assert.ok(csv.startsWith('\ufeff'))
  for (const line of lines) assert.match(line, /^"/)
  assert.ok(lines[3].startsWith('"\'=HYPERLINK'))
  for (const cell of lines.slice(1).flatMap(line => line.split('","'))) assert.doesNotMatch(cell, /^"?[=+\-@]/)
  assert.doesNotMatch(csv, /token=abc123|\/Users\/|private\/page/)
  assert.match(csv, /secret\.example\.com/)
  assert.match(csv, /22 Dec 2026, 23:10/)
})

test('the history page escapes every value, has no script and no outside address', () => {
  const rows = HOSTILE.map(name => row(name, { status: name, detail: name, kind: '"><script>' }))
  const page = historyPage(rows, OPTIONS)
  assert.match(page, /^<!doctype html>/)
  assert.doesNotMatch(page, /<script|<img/i)
  assert.match(page, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/)
  assert.match(page, /&quot;&gt;&lt;img src=x onerror=alert\(1\)&gt;/)
  assert.doesNotMatch(page, /token=abc123|\/Users\/|https?:\/\/(?!sonar)/)
  assert.match(page, /class="idle"/)
  assert.match(page, /8 of 8 shown/)
})

test('the short history summary says how many are shown, and keeps addresses and folders out', () => {
  const text = historySummary(HOSTILE.slice(6).map(name => row(name)), { total: 11, ...OPTIONS })
  assert.match(text, /^TESTY test history, 23 Dec 2026\n2 of 11 shown\n/)
  assert.doesNotMatch(text, /token=|\/Users\/|private\/page/)
  assert.equal(countWords(0, 0), 'Nothing has run yet')
  assert.equal(countWords(6, 11), '6 of 11 shown')
})

const report = () => ({
  summary: ['2 tests repaired and proved.', 'Opened /Users/sam/work/secret on https://x.example/a?b=1'],
  answers: { 'shared-claim': 'false-alarm', 'app-bug': 'correct' },
  problems: [
    { id: 'shared-claim', file: 'shared-claim.spec.mjs', measured: true, cause: 'shared-data', counts: [{ attempts: 4, passed: 0, failed: 4 }], plain: '<b>They shared a claim</b> in /Users/sam/x/y.', patch: { verdict: 'verified', fixedRuns: { passed: 20, total: 20 } }, pullRequest: { url: 'https://github.com/a/b/pull/1?token=zzz' } },
    { id: 'app-bug', file: 'app-bug.spec.mjs', measured: true, cause: 'app-bug', counts: [], plain: 'The Reject button is broken.', patch: null, pullRequest: { url: 'javascript:alert(1)' } }
  ]
})

test('the report summary names each problem, the proof and the link, and adds answers only when asked', () => {
  const without = reportSummary(report(), OPTIONS)
  assert.match(without, /^TESTY morning report, 23 Dec 2026\n2 tests repaired and proved\./)
  assert.match(without, /- shared-claim\.spec\.mjs: Repaired and proved\./)
  assert.match(without, /passed 20 of 20 repeated runs/)
  assert.match(without, /Pull request: https:\/\/github\.com\/a\/b\/pull\/1\n/)
  assert.match(without, /- app-bug\.spec\.mjs: App bug\./)
  assert.doesNotMatch(without, /Reviewer says|token=|\/Users\/|javascript:|b=1/)
  const withAnswers = reportSummary(report(), { ...OPTIONS, withAnswers: true })
  assert.match(withAnswers, /Reviewer says: False alarm\./)
  assert.match(withAnswers, /Reviewer says: Correct\./)
})

test('escaping covers all five characters', () => {
  assert.equal(escapeHtml(`<a href="x" onclick='y'>&</a>`), '&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;&lt;/a&gt;')
})
