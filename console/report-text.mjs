// Small helpers the parts of the report page share: numbers that may be missing, icons, links and one-line facts.
import { duration, plural } from './public/format.js'
import { escapeHtml, safeHttpsUrl } from './report-safe.mjs'

export const MISSING = 'not recorded'

export const isNumber = value => typeof value === 'number' && Number.isFinite(value)
export const count = value => (isNumber(value) ? value.toLocaleString('en') : MISSING)

export function seconds(ms) {
  if (!isNumber(ms)) return MISSING
  if (ms < 60_000) return plural(Math.max(1, Math.round(ms / 1000)), 'second')
  return duration(ms)
}

// `paths` comes from an icon file that `report-assets.mjs` has already checked.
export const svgIcon = paths => `<svg class="i" aria-hidden="true" fill="currentColor" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">${paths}</svg>`

// One paragraph: a bold label, then the text (which the caller has already cleaned).
export const para = (label, text) => `<p><b>${label}</b> ${text}</p>`

// A link only for a real https address; otherwise null.
export function linkTo(c, url, text) {
  const safe = safeHttpsUrl(url)
  return safe ? `<a href="${escapeHtml(safe)}" rel="noopener noreferrer">${c(text)}</a>` : null
}

export function prLink(c, problem, word = 'Pull request') {
  const { url, number } = problem.pullRequest ?? {}
  return linkTo(c, url, isNumber(number) ? `${word} ${number}` : word)
}

const SONAR = new Map([
  ['passed', 'SonarQube passed it.'],
  ['failed', 'SonarQube did not pass it.']
])

export const sonarSentence = problem => SONAR.get(problem.sonar?.status) ?? 'SonarQube has not finished checking it.'
