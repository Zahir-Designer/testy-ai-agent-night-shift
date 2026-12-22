import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Returns one numbered section of TESTY_RULES.md ("## 2. ..." up to the next "## ") exactly as written.
export function ruleSection(text, number) {
  const lines = text.split('\n')
  const start = lines.findIndex(line => line.startsWith(`## ${number}. `))
  if (start === -1) throw new Error(`TESTY_RULES.md has no section ${number}`)
  const length = lines.slice(start + 1).findIndex(line => line.startsWith('## '))
  return lines.slice(start, length === -1 ? undefined : start + 1 + length).join('\n').trim()
}

// The rules the Fixer must follow, read from the rule book at call time: section 2 and section 5.
export function fixerRules(repoRoot) {
  const text = readFileSync(join(repoRoot, 'TESTY_RULES.md'), 'utf8')
  return [ruleSection(text, 2), ruleSection(text, 5)].join('\n\n')
}
