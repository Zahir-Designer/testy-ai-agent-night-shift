// "Do you agree?": Correct, False alarm or Look later, saved through the console. It is the person's opinion: it is kept
// beside the results and changes no count, no verdict and no report line. Pressing the chosen answer again clears it.
import { api } from './api.js'
import { h, notice } from './dom.js'
import { ANSWER_LABEL } from './problem-look.js'

const OPINION = 'This is your opinion. It changes no count or result.'

// `saved` is the answer now (or undefined); `onSaved(answers)` hears the whole saved set after each change.
export function answerControl(shiftId, problemId, saved, onSaved) {
  let current = saved ?? null
  const problem = h('div', { 'aria-live': 'polite' })
  const buttons = Object.entries(ANSWER_LABEL).map(([value, label]) => h('button', { class: 'btn', type: 'button', 'data-answer': value, 'aria-pressed': String(current === value), onclick: () => choose(value) }, label))
  const mark = () => buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.answer === current)))

  async function choose(value) {
    const next = current === value ? null : value
    problem.replaceChildren()
    try {
      const { answers } = await api(`/api/shifts/${encodeURIComponent(shiftId)}/answers`, { problem: problemId, answer: next })
      current = answers[problemId] ?? null
      mark()
      onSaved(answers)
    } catch (failure) {
      problem.replaceChildren(notice('bad', h('strong', null, 'Your answer was not saved'), h('p', null, failure.message)))
    }
  }

  return h('div', { class: 'verdict-row' },
    h('span', { class: 'muted' }, 'Do you agree?'),
    h('span', { class: 'seg', role: 'group', 'aria-label': 'Your answer' }, buttons),
    h('span', { class: 'muted' }, OPINION),
    problem)
}
