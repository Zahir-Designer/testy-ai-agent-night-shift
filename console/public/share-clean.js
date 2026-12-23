// What may leave this computer inside a summary or a file: no folder paths and no full web addresses. A project is shown
// by its folder's name and a website by its name. Every value is also made safe for the place it goes into.

const WEB_ADDRESS = /https?:\/\/[^\s)"'<>]+/g
// Two or more segments after a slash (or a drive letter or ~). A slash inside a word, such as and/or, is left alone.
const FOLDER_PATH = /(?<![\w./:~\\-])(?:~|[A-Za-z]:)?(?:[\\/][^\s\\/,;()"'<>]+){2,}/g

function siteName(address) {
  try {
    return new URL(address).hostname
  } catch {
    return ''
  }
}

const lastSegment = path => path.split(/[\\/]/).filter(Boolean).at(-1) ?? ''

// One line of plain text: addresses become the site's name, folder paths become the folder's name.
export function cleanName(value) {
  return String(value ?? '')
    .replaceAll(WEB_ADDRESS, siteName)
    .replaceAll(FOLDER_PATH, lastSegment)
    .replaceAll(/\s+/g, ' ')
    .trim()
}

// A link that may be shared: a real https address, without its query or anything after #. Null otherwise.
export function sharedLink(value) {
  try {
    const link = new URL(String(value ?? ''))
    return link.protocol === 'https:' ? `${link.origin}${link.pathname}` : null
  } catch {
    return null
  }
}

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

export const escapeHtml = value => String(value ?? '').replaceAll(/[&<>"']/g, char => ENTITIES[char])

// A spreadsheet runs a cell that starts with one of these as a formula, so a ' goes in front. Every cell is quoted.
const FORMULA_START = /^[=+\-@\t\r]/

export function csvCell(value) {
  const text = String(value ?? '')
  const safe = FORMULA_START.test(text) ? `'${text}` : text
  return `"${safe.replaceAll('"', '""')}"`
}
