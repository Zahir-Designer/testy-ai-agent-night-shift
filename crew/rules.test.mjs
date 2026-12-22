import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { fixerRules, ruleSection } from './rules.mjs'
import { buildTask } from './roles/fixer.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const BOOK = readFileSync(new URL('../TESTY_RULES.md', import.meta.url), 'utf8')

test('ruleSection returns one section and stops at the next heading', () => {
  const text = '# T\n\n## 1. One\nalpha\n\n## 2. Two\nbeta\n## 3. Three\ngamma\n'
  assert.equal(ruleSection(text, 2), '## 2. Two\nbeta')
  assert.equal(ruleSection(text, 3), '## 3. Three\ngamma')
  assert.throws(() => ruleSection(text, 9), /no section 9/)
})

test('the Fixer rules are sections 2 and 5 of the real rule book, word for word', () => {
  const rules = fixerRules(ROOT)
  assert.ok(rules.includes(ruleSection(BOOK, 2)) && rules.includes(ruleSection(BOOK, 5)))
  assert.match(rules, /Never hide a real bug/)
  assert.match(rules, /A longer fixed pause is not a repair/)
  assert.doesNotMatch(rules, /Who does what/)
})

test('the task given to Tirion carries those rules and the evidence', () => {
  const finding = { cause: 'early-check', reason: 'looked too early', counts: [], failures: [] }
  const task = buildTask({ repoRoot: ROOT }, { file: 'early-check.spec.mjs' }, finding, 'earlier patch kept a pause')
  assert.match(task, /^Repair one flaky Playwright test\. Test file: early-check\.spec\.mjs/)
  assert.ok(task.includes(fixerRules(ROOT)))
  assert.match(task, /earlier patch kept a pause/)
})
