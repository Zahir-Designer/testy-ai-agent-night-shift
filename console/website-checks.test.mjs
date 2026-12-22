import test from 'node:test'
import assert from 'node:assert/strict'
import { readChecks, withoutChecksComments } from './website-checks.mjs'

const EXPECTED = "The claim's status says Pending, and there is an Approve button and a Reject button"

const TEST_FILE = lines => `import { test, expect } from './site-test.mjs'\ntest('claim', async ({ page }) => {\n  await page.goto('https://example.com/')\n${lines.map(line => `  ${line}`).join('\n')}\n})\n`

const GOOD = TEST_FILE([
  '// Checks: "status says Pending"',
  "await expect(page.getByText('Pending')).toBeVisible()",
  '',
  '// Checks: "an Approve button"',
  "await expect(page.getByRole('button', { name: 'Approve' })).toBeVisible()",
  '// Checks: "a Reject button"',
  "await expect.soft(page.getByRole('button', { name: 'Reject' })).toBeVisible()"
])

test('each Checks comment above its expect becomes one line of the list, in order', () => {
  assert.deepEqual(readChecks(GOOD, EXPECTED), { checks: ['status says Pending', 'an Approve button', 'a Reject button'], problems: [] })
})

test('other comments may sit between a Checks comment and its expect', () => {
  const source = TEST_FILE(['// Checks: "an Approve button"', '// the button is in the header', "await expect(page.getByRole('button')).toBeVisible()"])
  assert.deepEqual(readChecks(source, EXPECTED).problems, [])
})

test('a test with no Checks comment at all is refused', () => {
  const { checks, problems } = readChecks(TEST_FILE(["await expect(page.getByText('Pending')).toBeVisible()"]), EXPECTED)
  assert.deepEqual(checks, [])
  assert.match(problems.join(' '), /has no "\/\/ Checks:" comment right before it/)
  assert.match(readChecks(TEST_FILE([]), EXPECTED).problems.join(' '), /it has no "\/\/ Checks:" comment/)
})

test('a quote of words the person did not write is refused, and the words are named', () => {
  const { problems } = readChecks(TEST_FILE(['// Checks: "a Delete button"', "await expect(page.getByText('x')).toBeVisible()"]), EXPECTED)
  assert.deepEqual(problems, ['a "// Checks:" comment quotes words that were not written: "a Delete button"'])
})

test('a quote may differ from the typed words only in spacing', () => {
  const source = TEST_FILE(['// Checks: "status   says Pending"', "await expect(page.getByText('Pending')).toBeVisible()"])
  assert.deepEqual(readChecks(source, EXPECTED).problems, [])
  assert.deepEqual(readChecks(source, 'status\nsays Pending').problems, [])
})

test('a Checks comment not written in the quoted form is refused', () => {
  for (const comment of ['// Checks: status says Pending', '// Checks: ""', '// Checks:"status says Pending"', '// Checks: "status says Pending" and more']) {
    const { problems } = readChecks(TEST_FILE([comment, "await expect(page.getByText('Pending')).toBeVisible()"]), EXPECTED)
    assert.equal(problems.length, 1, comment)
    assert.match(problems[0], /is not written as/, comment)
  }
})

test('a Checks comment followed by anything but an expect is refused', () => {
  const clicked = TEST_FILE(['// Checks: "an Approve button"', "await page.getByRole('button').click()", "await expect(page.getByText('x')).toBeVisible()"])
  assert.deepEqual(readChecks(clicked, EXPECTED).problems, [
    'the "// Checks:" comment for "an Approve button" is not followed by an expect(...)',
    'an expect(...) has no "// Checks:" comment right before it'
  ])
  const last = TEST_FILE(['// Checks: "an Approve button"'])
  assert.match(readChecks(last, EXPECTED).problems[0], /not followed by an expect/)
  const twice = TEST_FILE(['// Checks: "an Approve button"', '// Checks: "a Reject button"', "await expect(page.getByText('x')).toBeVisible()"])
  assert.match(readChecks(twice, EXPECTED).problems[0], /for "an Approve button" is not followed/)
})

test('an expect without its own Checks comment is refused, so the list never hides a check', () => {
  const source = TEST_FILE(['// Checks: "an Approve button"', "await expect(page.getByText('a')).toBeVisible()", "await expect(page.getByText('b')).toBeVisible()"])
  const { checks, problems } = readChecks(source, EXPECTED)
  assert.deepEqual(checks, ['an Approve button'])
  assert.deepEqual(problems, ['an expect(...) has no "// Checks:" comment right before it'])
})

test('Checks comments are left out when the test is guarded for unsafe code', () => {
  const guarded = withoutChecksComments(TEST_FILE(['// Checks: "the process."', "await expect(page.getByText('x')).toBeVisible()"]))
  assert.ok(!guarded.includes('process'))
  assert.ok(guarded.includes('expect('))
})
