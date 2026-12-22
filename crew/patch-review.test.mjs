import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewPatch } from './patch-review.mjs'

const ORIGINAL = `import { test, expect } from './support/app.mjs'
test('reject is shown as Rejected', async ({ page }) => {
  await expect(page.getByRole('status')).toHaveText('Rejected')
})
`
const FILE = 'sample/early-check.spec.mjs'

function diffFor(path, body = '-a\n+b\n') {
  return `diff --git a/${path} b/${path}\nindex 1..2 100644\n--- a/${path}\n+++ b/${path}\n@@ -1 +1 @@\n${body}`
}

function review(patched, { diff = diffFor(FILE, `+${patched.split('\n').join('\n+')}\n`), path = FILE } = {}) {
  return reviewPatch({ diff, suspectPath: path, original: ORIGINAL, patched })
}

const GOOD = ORIGINAL.replace("await expect(page", "await page.reload()\n  await expect(page")

test('accepts a change to the one suspect file that keeps every outcome', () => {
  assert.deepEqual(review(GOOD), { ok: true, violations: [] })
})

test('rejects a patch that touches anything besides the suspect file', () => {
  const other = reviewPatch({ diff: diffFor('sample/support/app.mjs'), suspectPath: FILE, original: ORIGINAL, patched: ORIGINAL })
  assert.match(other.violations[0], /support\/app\.mjs/)
  const both = reviewPatch({ diff: diffFor(FILE) + diffFor('demo/server.mjs'), suspectPath: FILE, original: ORIGINAL, patched: GOOD })
  assert.equal(both.ok, false)
  assert.equal(reviewPatch({ diff: '', suspectPath: FILE, original: ORIGINAL, patched: ORIGINAL }).ok, false)
})

test('rejects new, deleted and renamed files', () => {
  for (const marker of ['new file mode 100644', 'deleted file mode 100644', 'rename from a.mjs', 'Binary files a and b differ']) {
    assert.equal(reviewPatch({ diff: `${diffFor(FILE)}${marker}\n`, suspectPath: FILE, original: ORIGINAL, patched: GOOD }).ok, false, marker)
  }
})

test('rejects removing or changing an expected outcome', () => {
  assert.match(review(ORIGINAL.replace("'Rejected'", "'Pending'")).violations.join(' '), /expected outcome "Rejected"/)
  assert.match(review(ORIGINAL.replace(/\n {2}await expect[^\n]*/, '')).violations.join(' '), /fewer assertions/)
})

test('rejects weakened assertions, renamed tests and removed tests', () => {
  assert.equal(review(GOOD.replace("toHaveText('Rejected')", "toHaveText('Rejected')\n  await expect(1).toBeTruthy()")).ok, false)
  assert.equal(review(GOOD.replace('toHaveText', 'not.toHaveText')).ok, false)
  assert.match(review(GOOD.replace('reject is shown as Rejected', 'renamed')).violations.join(' '), /renames the test/)
})

test('rejects a fixed pause, whether the patch adds it or keeps it', () => {
  for (const pause of ['await page.waitForTimeout(500)', 'await new Promise(resolve => setTimeout(resolve, 1000))']) {
    assert.match(review(GOOD.replace('await page.reload()', pause)).violations.join(' '), /fixed pause/, pause)
  }
  const withPause = ORIGINAL.replace('await expect(page', 'await page.waitForTimeout(250)\n  await expect(page')
  const longer = withPause.replace('250', '2000')
  const kept = reviewPatch({ diff: diffFor(FILE, '-250\n+2000\n'), suspectPath: FILE, original: withPause, patched: longer })
  assert.match(kept.violations.join(' '), /fixed pause/)
  assert.equal(review(GOOD.replace('await page.reload()', '// no waitForTimeout needed\n  await page.reload()')).ok, true)
})

test('rejects skip, fixme, retries and swallowed errors', () => {
  for (const added of ["test.skip('x', () => {})", "test.fixme(true)", "test.describe.configure({ retries: 2 })", 'try { await page.reload() } catch {}', 'await page.reload().catch(() => {})', 'await check() || true']) {
    assert.equal(review(`${GOOD}\n${added}\n`).ok, false, added)
  }
})

test('outcomes and titles are read in single, double and backtick quotes', () => {
  const original = 'test("shows it", async () => {\n  await expect(a).toHaveText(`Rejected`)\n  await expect(b).toBe("Done")\n})\n'
  assert.equal(reviewPatch({ diff: diffFor(FILE), suspectPath: FILE, original, patched: original }).ok, true)
  assert.match(reviewPatch({ diff: diffFor(FILE), suspectPath: FILE, original, patched: original.replace('`Rejected`', '`Pending`') }).violations.join(' '), /expected outcome "Rejected"/)
  assert.match(reviewPatch({ diff: diffFor(FILE), suspectPath: FILE, original, patched: original.replace('"Done"', "'Other'") }).violations.join(' '), /expected outcome "Done"/)
  assert.match(reviewPatch({ diff: diffFor(FILE), suspectPath: FILE, original, patched: original.replace('"shows it"', '`renamed`') }).violations.join(' '), /renames the test "shows it"/)
})

test('a pause is still found before a trailing comment, and a comment alone is ignored', () => {
  assert.match(review(GOOD.replace('await page.reload()', 'await page.waitForTimeout(500) // wait')).violations.join(' '), /fixed pause/)
  assert.equal(review(GOOD.replace('await page.reload()', 'await page.reload() // not waitForTimeout(5)')).ok, true)
})

test('a // inside a string is not a comment, so a pause after it is still found', () => {
  const pauses = [
    "await page.goto('http://x'); await page.waitForTimeout(500)",
    'await page.goto("http://x"); await page.waitForTimeout(500)',
    'await page.goto(`http://x`); await page.waitForTimeout(500)',
    "await page.goto('it\\'s http://x'); await page.waitForTimeout(500)",
    "await expect(page).toHaveURL(/a\\/\\//); await page.waitForTimeout(500)"
  ]
  for (const pause of pauses) assert.match(review(GOOD.replace('await page.reload()', pause)).violations.join(' '), /fixed pause/, pause)
})

test('a real comment after a string, or after code, still hides only the comment', () => {
  assert.equal(review(GOOD.replace('await page.reload()', "await page.goto('http://x') // waitForTimeout(5) is not used")).ok, true)
  assert.equal(review(GOOD.replace('await page.reload()', 'await page.reload() /* waitForTimeout(5) */')).ok, true)
  assert.equal(review(GOOD.replace('await page.reload()', "await page.goto('http://x') /* a */ // b waitForTimeout(5)")).ok, true)
})

test('long unusual lines are reviewed in a moment, not after a regular-expression blow-up', () => {
  const hostile = `${'test( '.repeat(20_000)}'${'x'.repeat(50_000)}\n${'// '.repeat(50_000)}`
  const started = Date.now()
  review(`${GOOD}\n${hostile}`)
  assert.ok(Date.now() - started < 2000)
})
