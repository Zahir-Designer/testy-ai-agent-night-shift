// The few sentences at the top of the morning report. Every number is counted from the saved results of the shift;
// a sentence is left out when there is nothing to say, and nothing is said that was not measured.
import { duration, plural } from './public/format.js'

const GATE_SENTENCES = {
  passed: 'SonarQube passed.',
  failed: 'SonarQube failed.',
  'not-configured': 'SonarQube is not set up.'
}

const countWhere = (problems, test) => problems.filter(test).length

// [how many, what to say about that many]. A count of zero says nothing.
function sentencesFor(counts) {
  return counts.filter(([count]) => count > 0).map(([count, say]) => say(count))
}

export function summarize({ problems, gateStatus, workingMs, interruptions, failures }) {
  const measured = problems.filter(problem => problem.measured)
  const verdictIs = verdict => problem => problem.patch?.verdict === verdict
  const needing = sentencesFor([
    [countWhere(measured, verdictIs('verified')), count => `${plural(count, 'test')} repaired and proved.`],
    [countWhere(measured, verdictIs('rejected')), count => `${count} ${count === 1 ? 'repair was' : 'repairs were'} turned down.`],
    [countWhere(measured, problem => problem.cause === 'app-bug'), count => `${plural(count, 'app bug')} ${count === 1 ? 'needs' : 'need'} you.`],
    [countWhere(measured, problem => problem.cause === 'inconclusive'), count => `${plural(count, 'test')} could not be explained yet.`]
  ])
  const trouble = sentencesFor([
    [failures, count => `${plural(count, 'thing')} went wrong.`],
    [interruptions, count => `The shift was cut off ${plural(count, 'time')}.`]
  ])
  const lead = measured.length === 0 ? ['No test has been measured yet.'] : needing
  return [
    ...(lead.length === 0 ? ['No test has been repaired yet.'] : lead),
    ...trouble,
    GATE_SENTENCES[gateStatus] ?? 'SonarQube has not been read yet.',
    `Worked alone for ${duration(workingMs)}.`
  ]
}
