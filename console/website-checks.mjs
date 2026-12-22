// The "// Checks:" comments in a test Tirion wrote. Each one quotes the part of the person's expected result that
// the expect(...) right below it covers. TESTY can prove the quotes are the person's own words, and that every
// expect has one. It cannot prove that the quotes add up to everything the person expects: the person decides that.

const CHECKS_PREFIX = '// Checks:'
const QUOTED = /^\/\/ Checks: "(.+)"$/
const EXPECT_CALL = /\bexpect(?:\.\w+)?\(/

const squash = text => text.replaceAll(/\s+/g, ' ').trim()
const isChecksComment = text => text.startsWith(CHECKS_PREFIX)
const isExpect = text => EXPECT_CALL.test(text)
const isCode = text => text !== '' && !text.startsWith('//')

// A "Checks" line is a comment, so it can never run. It is left out when the test is guarded for unsafe code, so
// the person's own words (for example "the process ends") are not mistaken for code.
export function withoutChecksComments(source) {
  return source.split('\n').filter(line => !isChecksComment(line.trim())).join('\n')
}

function readQuote(text, expected) {
  const quoted = QUOTED.exec(text)
  if (!quoted) return { problem: `a "${CHECKS_PREFIX}" comment is not written as ${CHECKS_PREFIX} "words from the expected result"` }
  if (!squash(expected).includes(squash(quoted[1]))) return { problem: `a "${CHECKS_PREFIX}" comment quotes words that were not written: "${quoted[1]}"` }
  return { quote: quoted[1] }
}

// `waiting` is the comment whose expect has not been seen yet. A comment already reported as wrong still claims
// the expect below it, so one mistake is not reported twice.
function createReader(expected) {
  const checks = []
  const problems = []
  let waiting = null
  const dropWaiting = () => {
    if (waiting?.quote) problems.push(`the "${CHECKS_PREFIX}" comment for "${waiting.quote}" is not followed by an expect(...)`)
    waiting = null
  }
  const onComment = text => {
    dropWaiting()
    waiting = readQuote(text, expected)
    if (waiting.problem) problems.push(waiting.problem)
  }
  const onExpect = () => {
    if (!waiting) problems.push('an expect(...) has no "// Checks:" comment right before it')
    else if (waiting.quote) checks.push(waiting.quote)
    waiting = null
  }
  return {
    read(text) {
      if (isChecksComment(text)) onComment(text)
      else if (isExpect(text)) onExpect()
      else if (isCode(text)) dropWaiting()
    },
    finish() {
      dropWaiting()
      if (checks.length === 0 && problems.length === 0) problems.push(`it has no "${CHECKS_PREFIX}" comment`)
      return { checks, problems: [...new Set(problems)] }
    }
  }
}

// What the test checks, in the person's own words, and what is wrong with the comments, if anything.
export function readChecks(source, expected) {
  const reader = createReader(expected)
  for (const line of source.split('\n')) reader.read(line.trim())
  return reader.finish()
}
