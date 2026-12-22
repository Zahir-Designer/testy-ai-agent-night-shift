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

const QUOTES = new Set(["'", '"', '`'])

// Where the comment that starts at `index` ends, or -1 when none starts there.
function commentEnd(text, index) {
  if (text[index] !== '/') return -1
  if (text[index + 1] === '/') {
    const lineEnd = text.indexOf('\n', index)
    return lineEnd === -1 ? text.length : lineEnd
  }
  if (text[index + 1] !== '*') return -1
  const close = text.indexOf('*/', index + 2)
  return close === -1 ? text.length : close + 2
}

// Where the string that opens at `index` ends. A ' or " string stops at its line end when it is never closed.
function stringEnd(text, index) {
  const quote = text[index]
  for (let at = index + 1; at < text.length; at++) {
    if (text[at] === '\\') at++
    else if (text[at] === quote) return at + 1
    else if (text[at] === '\n' && quote !== '`') return at
  }
  return text.length
}

// Removes comments but keeps every string whole, so a // inside a string is not mistaken for a comment.
// One pass with no regular expression, so no input can make it backtrack.
function withoutComments(text) {
  const parts = []
  let index = 0
  while (index < text.length) {
    const isString = QUOTES.has(text[index])
    const end = isString ? stringEnd(text, index) : commentEnd(text, index)
    if (end === -1) {
      // A backslash outside a string escapes the next character, as in the regular expression /a\/\//.
      const length = text[index] === '\\' ? 2 : 1
      parts.push(text.slice(index, index + length))
      index += length
    } else {
      parts.push(isString ? text.slice(index, end) : ' ')
      index = end
    }
  }
  return parts.join('')
}

// Checks the whole repaired file, so a pause the patch keeps counts as much as one it adds.
function pauseViolations(patched) {
  return withoutComments(patched).split('\n').some(line => FIXED_PAUSE.test(line)) ? ['adds or keeps a fixed pause (waitForTimeout or setTimeout); wait for the real result instead'] : []
}

// `suspectPath` is the one file a patch may change, relative to the repository root.
export function reviewPatch({ diff, suspectPath, original, patched }) {
  const violations = [...structuralViolations(diff, suspectPath), ...addedLineViolations(diff), ...pauseViolations(patched), ...preservedViolations(original, patched)]
  return { ok: violations.length === 0, violations }
}
