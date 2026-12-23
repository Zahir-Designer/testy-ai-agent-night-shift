// The Share box: a short list of ways to take a report or the history out of TESTY, and the plain line that TESTY itself
// sends nothing. `ways` are { name, text, icon, end, run }; `run({ withAnswers })` is called after the box has closed.
import { h } from './dom.js'
import { icon } from './icons.js'
import { say } from './toast.js'

const NOTHING_SENT = 'TESTY does not send anything. You choose who gets it.'
const ANSWERS_LABEL = 'Include my answers, such as Correct or False alarm'

function wayButton(way, dialog, includeAnswers) {
  const choose = () => {
    const withAnswers = includeAnswers?.checked ?? false
    dialog.close()
    // After the box is gone, so a print never takes the box with it. A failure is said, never lost.
    setTimeout(() => Promise.resolve(way.run({ withAnswers })).catch(error => say(error.message)), 0)
  }
  return h('button', { class: 'btn way', type: 'button', onclick: choose },
    icon(way.icon), h('span', null, h('strong', null, way.name), h('small', null, way.text)), icon(way.end))
}

// options: title, intro, ways, answers (true: offer the checkbox for the person's answers, ticked).
export function openShare({ title, intro, ways, answers = false }) {
  const titleId = 'share-title'
  const dialog = h('dialog', { class: 'share', 'aria-labelledby': titleId })
  const includeAnswers = answers ? h('input', { type: 'checkbox', id: 'with-answers', checked: true }) : null
  dialog.append(
    h('header', null,
      h('div', null, h('h2', { id: titleId }, title), h('p', null, intro)),
      h('button', { class: 'btn square', type: 'button', 'aria-label': 'Close', onclick: () => dialog.close() }, icon('x'))),
    h('div', { class: 'ways' }, ways.map(way => wayButton(way, dialog, includeAnswers))),
    h('div', { class: 'safe' },
      includeAnswers ? h('label', null, includeAnswers, ANSWERS_LABEL) : null,
      h('span', null, NOTHING_SENT)))
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close()
  })
  dialog.addEventListener('close', () => dialog.remove())
  document.body.append(dialog)
  dialog.showModal()
}
