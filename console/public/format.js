// Words and numbers for people. Nothing here makes up a value: a missing one is shown as missing.

export const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`

export function duration(ms) {
  const seconds = Math.max(0, Math.round((ms ?? 0) / 1000))
  const [hours, minutes, rest] = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
  if (hours > 0) return `${hours} h ${String(minutes).padStart(2, '0')} min`
  return minutes > 0 ? `${minutes} min ${String(rest).padStart(2, '0')} s` : `${rest} s`
}

export function dateTime(iso) {
  if (!iso) return 'not recorded'
  return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

// A date and time to the minute, with the year: for lists, summaries and files that people keep.
export function dateMinutes(iso, timeZone) {
  const date = new Date(iso)
  if (!iso || Number.isNaN(date.getTime())) return 'not recorded'
  return date.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone })
}

export const percent = value => (value === null || value === undefined ? 'n/a' : `${value}%`)

// The crew's own log and report say "patrol"; every screen says "round".
const roundWords = text => text.replaceAll(/\b([Pp])atrol(s?)\b/g, (_, first, ending) => `${first === 'P' ? 'R' : 'r'}ound${ending}`)

// The crew writes Markdown into its report; the screen shows the same sentences without the symbols.
export const plainText = text => roundWords(String(text).replaceAll('**', '').replaceAll('`', ''))

// A capital letter at the start of the text and after each full stop, question mark or exclamation mark.
export const sentenceCase = text => text.replaceAll(/(^|[.!?] )([a-z])/g, (_, lead, letter) => lead + letter.toUpperCase())

// The report asks the reader to review a patch file. The screen has no patch file to open: the words become a link to
// the code change shown on the page, which the caller makes.
const REVIEW_PATCH = /^review patches\/[A-Za-z0-9._-]+\.diff( .*)?$/

export function reviewLink(text) {
  const match = REVIEW_PATCH.exec(text)
  return match ? { link: 'Review the code change', rest: match[1] ?? '' } : null
}

export const SHIFT_STATUS = {
  running: ['Running now', 'live'],
  interrupted: ['Cut off: can be resumed', 'warn'],
  stopped: ['Stopped: can be resumed', 'warn'],
  finished: ['Finished', 'good'],
  error: ['Stopped by an error', 'bad']
}

export const JOB_STATUS = {
  writing: ['Tirion is writing the test', 'live'],
  review: ['Waiting for you to read the test', 'warn'],
  running: ['Running', 'live'],
  done: ['Finished', 'good'],
  error: ['Did not finish', 'bad'],
  stopped: ['Stopped by you', 'warn'],
  interrupted: ['Cut off', 'warn']
}

export const LABEL_TEXT = {
  'none seen': 'no failure seen',
  'every time': 'fails every time',
  frequent: 'fails frequently (10% of runs or more)',
  occasional: 'fails occasionally (under 10% of runs)',
  'not measured': 'not measured'
}

export const CAUSE_TEXT = {
  'shared-data': 'Shared data',
  'early-check': 'Checked too early',
  'app-bug': 'App bug',
  inconclusive: 'Not sure'
}
