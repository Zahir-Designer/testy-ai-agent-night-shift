// The first thing the morning report shows for each problem: what was found, the bars before and after the repair, the
// proof in a sentence, and the person's answer. Everything else about the problem is under "Show the details".
import { answerControl } from './answers-control.js'
import { h } from './dom.js'
import { plural } from './format.js'
import { beforeCounts, isAppBug, problemLook, problemTitle } from './problem-look.js'
import { stateMark } from './state.js'

const NOT_RECORDED = 'not recorded'

function track(passed, total) {
  const fill = h('i', { class: passed < total ? 'o' : '' })
  fill.style.setProperty('width', `${total > 0 ? Math.round((passed / total) * 100) : 0}%`)
  return h('span', { class: 'track', 'aria-hidden': 'true' }, fill)
}

function barRow(label, counts, empty) {
  if (!counts) return [h('span', null, label), h('span', { class: 'track', 'aria-hidden': 'true' }), h('span', null, empty)]
  return [h('span', null, label), track(counts.passed, counts.total), h('span', null, `${counts.passed} of ${counts.total} passed`)]
}

function bars(problem) {
  const fixed = problem.patch?.fixedRuns ?? null
  return h('div', { class: 'bars' }, barRow('Before', beforeCounts(problem), NOT_RECORDED), problem.patch ? barRow('After', fixed, 'not proved yet') : null)
}

function proofLine(problem) {
  const { patch } = problem
  if (isAppBug(problem)) return 'This is a fault in the app, so TESTY left the test alone.'
  if (!patch) return 'TESTY has changed nothing for this test.'
  if (!patch.brokenAppCaught) return 'The check with a broken app has not finished.'
  const { caught, total } = patch.brokenAppCaught
  return `TESTY broke the app ${plural(total, 'time')} on purpose. The repaired test caught it ${plural(caught, 'time')}.`
}

function reviewLink(problem) {
  const { pullRequest } = problem
  if (!pullRequest?.url) return null
  return h('a', { class: 'btn', href: pullRequest.url, target: '_blank', rel: 'noopener noreferrer' }, `Review pull request ${pullRequest.number}`)
}

export function findingCard(problem, shift) {
  if (!problem.measured) return h('div', { class: 'card' }, h('h2', null, problem.file), h('p', { class: 'sub' }, 'Not measured yet.'))
  const [word, kind] = problemLook(problem)
  return h('div', { class: 'card finding' },
    h('h2', null, problemTitle(problem)),
    h('p', { class: 'sub' }, `Found in ${problem.file}. ${problem.plain}`),
    isAppBug(problem) ? null : bars(problem),
    h('p', { class: 'proof' }, proofLine(problem)),
    h('div', { class: 'row' }, stateMark(word, kind), reviewLink(problem)),
    answerControl(shift.id, problem.id, shift.answers[problem.id], shift.onSaved))
}
