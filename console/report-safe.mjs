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

// Plain string handling: a pattern for "slashes at the end" is slow on text that is full of slashes.
function withoutTrailingSlashes(text) {
  let end = text.length
  while (end > 0 && text[end - 1] === '/') end -= 1
  return text.slice(0, end)
}

// `projectRoot` is shown as a relative path or as "the project folder"; `hide` lists exact values (for example the ones
// read from `.env`) that must never appear.
export function createCleaner({ projectRoot = '', hide = [] } = {}) {
  const root = withoutTrailingSlashes(String(projectRoot))
  const secrets = hide.filter(value => typeof value === 'string' && value.length >= 4)
  return value => {
    let text = plainText(String(value ?? ''))
    for (const secret of secrets) text = text.replaceAll(secret, '[hidden]')
    if (root) text = text.replaceAll(`${root}/`, '').replaceAll(root, 'the project folder')
    text = text.replace(SETTING, (whole, name) => (name.includes('_') ? `${name}=[hidden]` : whole))
    return text.replace(HOME_FOLDER, (_, lead) => `${lead}${HIDDEN_FOLDER}`).replace(OUTSIDE_FOLDER, (_, lead) => `${lead}${HIDDEN_FOLDER}`)
  }
}
