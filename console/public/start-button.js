// Every start button follows one rule: while TESTY is busy it shows the wait and opens the running work.
// The button keeps its id in both states, so keyboard focus stays where it was when the state changes.
import { waitWords } from './countdown.js'
import { h } from './dom.js'
import { watchBusy } from './feed.js'
import { icon } from './icons.js'

const WAIT_TITLE = 'TESTY runs one test at a time. Open what is running.'

// options: label, id, iconName, submit (a form's own submit button), onStart (a plain button's click), lead (the words
// before the time left). `scope` stops the watching when the screen is left or drawn again.
export function startButton(scope, { label, id, iconName, submit = false, onStart, lead = 'Free in' }) {
  const host = h('span', { class: 'start' })
  const ready = () => h('button', { class: 'btn primary', type: submit ? 'submit' : 'button', id, onclick: submit ? null : onStart }, iconName ? icon(iconName) : null, label)
  const waiting = words => h('button', { class: 'btn secondary wait', type: 'button', id, title: WAIT_TITLE, onclick: () => { location.hash = '#/running' } }, icon('pulse'), h('span', null, words))

  scope.add(watchBusy((busy, now) => {
    if (!busy) return host.replaceChildren(ready())
    const words = waitWords(busy, now, lead)
    const shown = host.querySelector('.wait span')
    if (shown) shown.textContent = words
    else host.replaceChildren(waiting(words))
  }))
  return host
}
