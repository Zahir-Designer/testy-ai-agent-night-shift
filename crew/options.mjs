import { parseArgs } from 'node:util'
import { MAX_PROOF_RUNS } from './proof-seeds.mjs'

const UNIT_MS = { ms: 1, s: 1000, m: 60_000, h: 3_600_000 }
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

// "6.5h", "15m", "30s" or "500ms"; a bare number means seconds.
export function parseDuration(text) {
  const match = /^(\d+(?:\.\d+)?)(ms|s|m|h)?$/.exec(String(text).trim())
  if (!match) throw new Error(`Cannot read the duration "${text}". Use values such as 6.5h, 15m or 30s.`)
  return Math.round(Number(match[1]) * UNIT_MS[match[2] ?? 's'])
}

// An empty text is refused too: Number('') is 0, which would pass for a value the person never wrote.
function wholeNumber(text, name, { min = 1, max = Number.MAX_SAFE_INTEGER } = {}) {
  const value = text.trim() === '' ? Number.NaN : Number(text)
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(`${name} must be a whole number from ${min} to ${max}`)
  return value
}

const OPTIONS = {
  id: { type: 'string' },
  resume: { type: 'string' },
  duration: { type: 'string' },
  interval: { type: 'string' },
  repetitions: { type: 'string' },
  patrols: { type: 'string' },
  'proof-runs': { type: 'string' },
  'max-tirion-calls': { type: 'string' },
  'tirion-timeout': { type: 'string' },
  'tirion-reconnect-wait': { type: 'string' },
  'sonar-wait': { type: 'string' },
  'sonar-poll': { type: 'string' },
  publish: { type: 'boolean' }
}

const CONVERTERS = {
  duration: value => ['durationMs', parseDuration(value)],
  interval: value => ['intervalMs', parseDuration(value)],
  repetitions: value => ['repetitions', wholeNumber(value, '--repetitions')],
  patrols: value => ['maxPatrols', wholeNumber(value, '--patrols')],
  'proof-runs': value => ['proofRuns', wholeNumber(value, '--proof-runs', { max: MAX_PROOF_RUNS })],
  // 0 is allowed: it means "never call Tirion this shift".
  'max-tirion-calls': value => ['maxTirionCalls', wholeNumber(value, '--max-tirion-calls', { min: 0 })],
  'tirion-timeout': value => ['tirionTimeoutMs', parseDuration(value)],
  'tirion-reconnect-wait': value => ['tirionReconnectWaitMs', parseDuration(value)],
  'sonar-wait': value => ['sonarWaitMs', parseDuration(value)],
  'sonar-poll': value => ['sonarPollMs', parseDuration(value)],
  publish: value => ['publish', value]
}

export function parseOptions(argv, now = new Date()) {
  const { values } = parseArgs({ args: argv, options: OPTIONS, strict: true })
  const resume = values.resume !== undefined
  const id = values.resume ?? values.id ?? `shift-${now.toISOString().replaceAll(/[-:]/g, '').slice(0, 13)}`
  if (!SAFE_ID.test(id)) throw new Error(`The shift id "${id}" may only use letters, digits, dot, dash and underscore`)
  const settings = Object.fromEntries(Object.entries(CONVERTERS).filter(([name]) => values[name] !== undefined).map(([name, convert]) => convert(values[name])))
  return { id, resume, ...settings }
}
