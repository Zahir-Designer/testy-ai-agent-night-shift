// The three facts at the top of "Why TESTY", from the newest shift. With no shift there is nothing to say, so no strip.
import { duration, plural } from './format.js'
import { NOT_RECORDED } from './overview-facts.js'

const isNumber = value => typeof value === 'number' && Number.isFinite(value)

export function whyFactsOf(latest) {
  if (!latest) return null
  return [
    {
      label: 'Tests repeated',
      value: isNumber(latest.testRuns) ? latest.testRuns.toLocaleString('en-US') : NOT_RECORDED,
      note: isNumber(latest.roundsFinished) ? `in ${plural(latest.roundsFinished, 'round')} of this shift` : 'rounds not recorded'
    },
    { label: 'Worked alone', value: isNumber(latest.workingMs) ? duration(latest.workingMs) : NOT_RECORDED, note: 'time TESTY worked unattended' },
    { label: 'Repaired and proved', value: isNumber(latest.repaired) ? String(latest.repaired) : NOT_RECORDED, note: 'you decide what is merged' }
  ]
}
