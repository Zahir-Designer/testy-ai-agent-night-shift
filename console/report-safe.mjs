// What may be put on the report page: every value is cleaned, then escaped. No folder paths outside the project,
// no value from `.env`, and links only to real https addresses.
import { plainText } from './public/format.js'

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ENTITIES[char])

// An address is a link only when it is a real https address without a user name or password.
export function safeHttpsUrl(value) {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' && url.hostname.includes('.') && !url.username && !url.password ? url.href : null
  } catch {
    return null
  }
}

const SETTING = /\b([A-Z][A-Z0-9_]*)=\S+/g
const OUTSIDE_FOLDER = /(^|[\s("'=])\/[^\s"'<>)]+/g
const HOME_FOLDER = /(^|[\s("'=])(?:~\/|\.\.\/|[A-Za-z]:\\)[^\s"'<>)]*/g
const HIDDEN_FOLDER = 'a folder outside the project'

// Two rules for hiding folders. The prose rule is strict: any word that begins with a slash is hidden, and so is any `../`.
// The code rule is narrow, for the lines of a code change: it hides only paths that start at a computer's own folders, so
// comments, web routes, regular expressions and web addresses stay exactly as written. All patterns are linear: each
// token is one literal start followed by one character class, and nothing is nested.
const COMPUTER_FOLDER = /(^[+\- ]?|[^\w./:~\\-])\/(?:Users|home|root|private|tmp|var|etc|opt|Volumes|mnt)(?![\w-])(?:\/[^\s"'<>)`]*)?/g
const CODE_HOME_FOLDER = /(^[+\- ]?|[^\w./:~\\-])(?:~\/|[A-Za-z]:\\)[^\s"'<>)`]*/g
const CODE_UP_FOLDER = /(^[+\- ]?|[^\w./:~\\-])\.\.\/[^\s"'<>)`]*/g
const FILE_ADDRESS = /file:\/\/[^\s"'<>)`]*/gi

// Plain string handling: a pattern for "slashes at the end" is slow on text that is full of slashes.
function withoutTrailingSlashes(text) {
  let end = text.length
  while (end > 0 && text[end - 1] === '/') end -= 1
  return text.slice(0, end)
}

// The values every rule hides: `hide`, the project folder and settings read from `.env`.
function withoutPrivateValues(text, { root, secrets }) {
  let result = text
  for (const secret of secrets) result = result.replaceAll(secret, '[hidden]')
  if (root) result = result.replaceAll(`${root}/`, '').replaceAll(root, 'the project folder')
  return result.replace(SETTING, (whole, name) => (name.includes('_') ? `${name}=[hidden]` : whole))
}

function privateValues({ projectRoot, hide }) {
  return { root: withoutTrailingSlashes(String(projectRoot)), secrets: hide.filter(value => typeof value === 'string' && value.length >= 4) }
}

// The prose rule. `projectRoot` is shown as a relative path or as "the project folder"; `hide` lists exact values (for
// example the ones read from `.env`) that must never appear.
export function createProseCleaner({ projectRoot = '', hide = [] } = {}) {
  const values = privateValues({ projectRoot, hide })
  return value => {
    const text = withoutPrivateValues(plainText(String(value ?? '')), values)
    return text.replace(HOME_FOLDER, (_, lead) => `${lead}${HIDDEN_FOLDER}`).replace(OUTSIDE_FOLDER, (_, lead) => `${lead}${HIDDEN_FOLDER}`)
  }
}

export const createCleaner = createProseCleaner

// How many folders a path written inside the file at `file` may climb with `../` and still stay in the project.
function folderDepth(file) {
  const parts = String(file ?? '').split('/').filter(part => part && part !== '.')
  return Math.max(0, parts.length - 1)
}

function climbs(path) {
  let count = 0
  while (path.startsWith('../', count * 3)) count += 1
  return count
}

// The code rule, for one line of a code change. The line is not rewritten as prose (no symbols removed): it stays exact
// except for the values that are private. `file` is the changed file; a `../` that does not leave the project stays.
export function createDiffCleaner({ projectRoot = '', hide = [] } = {}) {
  const values = privateValues({ projectRoot, hide })
  const hidden = (_, lead) => `${lead}${HIDDEN_FOLDER}`
  return (line, file) => {
    const depth = folderDepth(file)
    const outside = (whole, lead) => (climbs(whole.slice(lead.length)) > depth ? `${lead}${HIDDEN_FOLDER}` : whole)
    return withoutPrivateValues(String(line ?? ''), values)
      .replace(FILE_ADDRESS, HIDDEN_FOLDER)
      .replace(COMPUTER_FOLDER, hidden)
      .replace(CODE_HOME_FOLDER, hidden)
      .replace(CODE_UP_FOLDER, outside)
  }
}
