// One line of the rounded form box: a small name chip, then the field, then an optional hint under it.
// `control` is built by the caller and must have the id given here. A `quiet` hint repeats what the placeholder
// already says, so it is kept for screen readers and left out of view.
import { h } from './dom.js'

export function boxLine(id, name, control, hint, quiet = false) {
  return h('div', { class: 'line' },
    h('label', { for: id }, h('span', { class: 'chip' }, name), control),
    hint ? h('p', { class: quiet ? 'hint sr-only' : 'hint', id: `${id}-hint` }, hint) : null)
}

// A text box that starts one line high and grows with what is typed. The height is set through the style object,
// which the content policy allows (an inline style attribute is not).
export function growingBox(properties) {
  const box = h('textarea', { rows: '1', ...properties })
  const grow = () => {
    box.style.setProperty('height', 'auto')
    box.style.setProperty('height', `${box.scrollHeight}px`)
  }
  box.addEventListener('input', grow)
  return box
}
