// The one friendly line that opens both versions of the morning report. It is picked by fixed rules from facts already
// counted from the shift's saved results, so it is always true for this shift and never random.
const RESUME_NOTE = 'Resume it and it carries on from its last saved step.'

const unfinished = interruptions => interruptions.some(item => !item.resumedAt)

// Rules are tried in order and the first that fits is used. A rule returns a line, or null to pass.
const RULES = [
  facts => (facts.status === 'running' ? 'The shift is still running, so this is a first look.' : null),
  facts => (facts.roundsFinished === 0 ? 'No round has finished yet, so there is nothing to read yet.' : null),
  facts => (facts.status === 'error' ? 'The shift stopped with an error. What happened is listed below.' : null),
  facts => (facts.status === 'interrupted' || unfinished(facts.interruptions) ? `The shift was cut off and is not finished. ${RESUME_NOTE}` : null),
  facts => (facts.status === 'stopped' ? `The shift was stopped before it finished. ${RESUME_NOTE}` : null),
  facts => {
    if (facts.appBugs === 0) return null
    return facts.appBugs === 1
      ? 'TESTY found a real bug in your app. It needs a person, and it is listed first below.'
      : 'TESTY found real bugs in your app. They need a person, and they are listed first below.'
  },
  facts => (facts.failures > 0 ? 'Part of the shift went wrong. What happened is listed below.' : null),
  facts => (facts.interruptions.length > 0 ? 'The shift was cut off, but it carried on from its saved steps and finished.' : null)
]

const CLEAN_SHIFT = 'A clean shift: it finished and nothing went wrong.'

// `facts`: the shift's status, how many rounds finished, how many tests show an app bug, the interruptions
// (each with `resumedAt`, or null when it never resumed) and how many things went wrong.
export function morningGreeting(facts) {
  for (const rule of RULES) {
    const line = rule(facts)
    if (line) return line
  }
  return CLEAN_SHIFT
}
