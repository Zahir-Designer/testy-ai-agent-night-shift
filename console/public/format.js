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

export const percent = value => (value === null || value === undefined ? 'n/a' : `${value}%`)

// The crew writes Markdown into its report; the screen shows the same sentences without the symbols.
export const plainText = text => String(text).replaceAll('**', '').replaceAll('`', '')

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
