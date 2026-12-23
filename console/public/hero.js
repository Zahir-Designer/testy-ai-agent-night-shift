// The parts every main screen is built from: a title block with the skyline, a strip of facts, and bands.
import { h } from './dom.js'
import { icon } from './icons.js'
import { skyline } from './picture.js'

const SKYLINE = skyline()

export function hero(title, subtitle, action) {
  return h('section', { class: 'hero' },
    h('pre', { 'aria-hidden': 'true' }, SKYLINE),
    h('h1', null, title),
    h('p', null, subtitle),
    action ? h('div', { class: 'act' }, action) : null)
}

// A full-width band between two lines. `kind` is an extra class such as `pad` (space around cards).
export const band = (kind, ...children) => h('section', { class: `band ${kind}`.trim() }, ...children)

// items: [{ label, value, note }]
export function stats(items) {
  return h('dl', { class: 'band stats' }, items.map(item => h('div', null,
    h('dt', null, item.label),
    h('dd', { class: item.tone ? `value ${item.tone}` : 'value' }, item.value),
    h('dd', { class: 'note' }, item.note))))
}

export const guideLink = () => h('a', { class: 'btn', href: '#/guide' }, icon('book-open'), 'Show me how')
