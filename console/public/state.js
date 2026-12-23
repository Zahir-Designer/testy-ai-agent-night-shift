// Every state is shown three ways: an icon in a filled circle, a colour and a word. Colour is never the only signal.
import { h } from './dom.js'
import { icon } from './icons.js'

// kind: [bold icon name (empty: a question mark), colour of the circle]
const LOOKS = {
  good: ['check', 'good'],
  live: ['play', 'heat'],
  warn: ['pause', 'heat'],
  bad: ['x', 'bad'],
  idle: ['pause', 'idle'],
  flaky: ['shuffle', 'heat'],
  bug: ['bug', 'bad'],
  unsure: ['', 'idle']
}

export function badge(kind) {
  const [name, tone] = LOOKS[kind] ?? LOOKS.unsure
  return h('span', { class: `badge ${tone}`, 'aria-hidden': 'true' }, name ? icon(`${name}-bold`) : '?')
}

export function stateMark(text, kind) {
  return h('span', { class: 'state' }, badge(kind), text)
}

// A state when it has a kind; a plain label (not a state) when it has none.
export function pill(text, kind = '') {
  return kind ? stateMark(text, kind) : h('span', { class: 'tag' }, text)
}
