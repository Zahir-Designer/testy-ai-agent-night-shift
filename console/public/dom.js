// Builds page elements from plain values. Text is always added as text, never as HTML, so nothing read from a file,
// a website or an AI can inject markup into the page.
import { icon } from './icons.js'

export function h(tag, props, ...children) {
  const element = document.createElement(tag)
  for (const [name, value] of Object.entries(props ?? {})) {
    if (value === false || value === null || value === undefined) continue
    if (name.startsWith('on')) element.addEventListener(name.slice(2), value)
    else if (name === 'class') element.className = value
    else element.setAttribute(name, value === true ? '' : value)
  }
  element.append(...children.flat().filter(child => child !== null && child !== undefined && child !== false))
  return element
}

const NOTICE_ROLES = { bad: 'alert', warn: 'status', info: 'status', good: 'status' }
const NOTICE_ICONS = { good: 'check', info: 'info', warn: 'warning', bad: 'warning' }

// A box that says something: kind is info, warn, bad or good. Colour is never the only signal, so the text says it too,
// and a small icon stands before the title (the first <strong>).
export function notice(kind, ...children) {
  const title = children.find(child => child?.tagName === 'STRONG')
  title?.prepend(icon(NOTICE_ICONS[kind] ?? 'info'))
  return h('div', { class: `notice ${kind}`, role: NOTICE_ROLES[kind] }, ...children)
}

// A labelled field. `control` is built by the caller and must have the id given here.
export function field(id, label, control, hint) {
  return h('div', { class: 'field' }, h('label', { for: id }, label), control, hint ? h('p', { class: 'hint', id: `${id}-hint` }, hint) : null)
}

export function checkbox(id, label) {
  return h('div', { class: 'check' }, h('input', { type: 'checkbox', id, name: id }), h('label', { for: id }, label))
}

export function table(headings, rows) {
  return h('div', { class: 'table-wrap' }, h('table', null,
    h('thead', null, h('tr', null, headings.map(text => h('th', { scope: 'col' }, text)))),
    h('tbody', null, rows.map(cells => h('tr', null, cells.map(cell => h('td', null, cell)))))))
}

export function setPage(root, ...children) {
  root.replaceChildren(h('div', { class: 'page' }, ...children))
}

// A screen drawn as full-width bands (title block, facts, cards) fills the page column itself.
export function setScreen(root, ...children) {
  root.replaceChildren(...children.filter(child => child !== null && child !== undefined && child !== false))
}

// What every screen shows when its data cannot be loaded: the plain reason, and what to try.
export function showLoadError(root, error) {
  setPage(root, h('h1', null, 'TESTY could not load this screen'), notice('bad', h('strong', null, 'What went wrong'), h('p', null, error.message), h('p', null, 'TESTY tries again by itself. If this stays, check the terminal where `npm start` runs.')))
}

export function codeBlock(lines, label) {
  return h('pre', { class: 'code', tabindex: '0', 'aria-label': label }, h('code', null, lines.join('\n')))
}
