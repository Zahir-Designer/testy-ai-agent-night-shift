// The Verifier's static rules. They read only the diff and the two versions of the suspect file,
// and know nothing about how the patch was made.

const FORBIDDEN_ADDITIONS = [
  [/\.(skip|fixme|fail|only)\b/, 'adds skip, fixme, fail or only'],
  [/\bretries\b/, 'adds retries'],
  [/\bcatch\b|\.catch\(|\|\|\s*true\b/, 'swallows errors'],
  [/\.not\.|toBeTruthy|toBeFalsy|toBeDefined/, 'adds a weaker assertion']
]
// A fixed pause is not a repair (rule book section 5): the repaired test must wait for the real result.
const FIXED_PAUSE = /\bwaitForTimeout\s*\(|\bsetTimeout\s*\(|\bsetInterval\s*\(|\bsleep\s*\(|\bwait\s*\(\s*\d|\bdelay\s*\(\s*\d/
// A string literal is matched one quote style at a time (single, double, backtick), so no part of
// the text can be scanned twice; the captured text is in the first group that matched.
const OUTCOME = /\.(?:toHaveText|toBe|toEqual|toStrictEqual|toContain|toMatch|toHaveValue)\(\s*(?:'([^']*)'|"([^"]*)"|`([^`]*)`)/g
const TITLE = /\btest\(\s*(?:'([^']*)'|"([^"]*)"|`([^`]*)`)/g
const ASSERTION = /\bexpect(?:\.poll)?\(/g

const literals = (text, pattern) => new Set([...text.matchAll(pattern)].map(match => match[1] ?? match[2] ?? match[3]))
const countOf = (text, pattern) => [...text.matchAll(pattern)].length

export function changedFiles(diff) {
  return [...diff.matchAll(/^diff --git a\/(\S+) b\/(\S+)$/gm)].map(match => (match[1] === match[2] ? match[1] : `${match[1]} -> ${match[2]}`))
}

function structuralViolations(diff, suspectPath) {
  const files = changedFiles(diff)
  const violations = files.filter(name => name !== suspectPath).map(name => `changes ${name}, which is not the suspect test file`)
  if (files.length === 0) violations.push('changes nothing')
  if (/^(new file|deleted file|rename (from|to)|Binary files)/m.test(diff)) violations.push('adds, deletes, renames or replaces a file')
  return violations
}

function addedLineViolations(diff) {
  const added = diff.split('\n').filter(line => line.startsWith('+') && !line.startsWith('+++'))
  return FORBIDDEN_ADDITIONS.filter(([pattern]) => added.some(line => pattern.test(line))).map(([, message]) => message)
}

function preservedViolations(original, patched) {
  const violations = []
  const missing = [...literals(original, OUTCOME)].filter(outcome => !literals(patched, OUTCOME).has(outcome))
  if (missing.length > 0) violations.push(`removes the expected outcome ${missing.map(value => `"${value}"`).join(', ')}`)
  const lostTitles = [...literals(original, TITLE)].filter(title => !literals(patched, TITLE).has(title))
  if (lostTitles.length > 0) violations.push(`removes or renames the test "${lostTitles[0]}"`)
  if (countOf(patched, ASSERTION) < countOf(original, ASSERTION)) violations.push('has fewer assertions than before')
  return violations
}

function withoutLineComment(line) {
  const start = line.indexOf('//')
  return start === -1 ? line : line.slice(0, start)
}

// Checks the whole repaired file, so a pause the patch keeps counts as much as one it adds.
function pauseViolations(patched) {
  return patched.split('\n').some(line => FIXED_PAUSE.test(withoutLineComment(line))) ? ['adds or keeps a fixed pause (waitForTimeout or setTimeout); wait for the real result instead'] : []
}

// `suspectPath` is the one file a patch may change, relative to the repository root.
export function reviewPatch({ diff, suspectPath, original, patched }) {
  const violations = [...structuralViolations(diff, suspectPath), ...addedLineViolations(diff), ...pauseViolations(patched), ...preservedViolations(original, patched)]
  return { ok: violations.length === 0, violations }
}
