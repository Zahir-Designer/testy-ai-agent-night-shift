import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// A finding keeps the same ID after a restart, and in a later shift, for as long as the test file is unchanged.
// The branch name and the saved pull request reference hang on it, so the same finding can never get a second
// branch or a second pull request. The cause is left out on purpose: a cause that flips between rounds is still one finding.
export function findingId(repoRoot, suspect) {
  const source = readFileSync(join(repoRoot, 'sample', suspect.file))
  const fingerprint = createHash('sha256').update(suspect.id).update('\0').update(source).digest('hex').slice(0, 8)
  return `${suspect.id}-${fingerprint}`
}
