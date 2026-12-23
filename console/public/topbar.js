// The top bar: what is running (while something is), the theme, help, Star on GitHub, and on the right either
// the wait for the next test or the orange New test button. Both come from the one shared poll.
import { workName } from './countdown.js'
import { h } from './dom.js'
import { watchBusy } from './feed.js'
import { icon } from './icons.js'
import { starLink } from './links.js'
import { startButton } from './start-button.js'
import { themeButton } from './theme-button.js'

function runningButton(scope) {
  const name = h('span')
  const button = h('a', { class: 'btn now', href: '#/running', hidden: true }, h('i', { class: 'dot', 'aria-hidden': 'true' }), name, icon('caret-down'))
  scope.add(watchBusy(busy => {
    button.hidden = !busy
    if (busy) name.textContent = workName(busy)
  }))
  return button
}

export function buildTopbar(scope) {
  return h('header', { class: 'top' },
    runningButton(scope),
    h('span', { class: 'sp' }),
    themeButton(),
    h('a', { class: 'btn opt', href: '#/guide' }, icon('question'), 'Help'),
    starLink(),
    startButton(scope, { label: 'New test', id: 'new-test', iconName: 'plus', lead: 'Next test in', onStart: () => { location.hash = '#/website' } }))
}
