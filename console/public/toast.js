// One short message at the bottom of the page ("Copied"), announced to screen readers and gone after a few seconds.
// It is made once, empty, so the announcement is heard when the words arrive. It is never used to ask for anything.
import { h } from './dom.js'

const SHOWN_MS = 4000

const toast = h('div', { class: 'toast', role: 'status' })
document.body.append(toast)
let timer = null

export function say(text) {
  toast.replaceChildren(text)
  clearTimeout(timer)
  timer = setTimeout(() => toast.replaceChildren(), SHOWN_MS)
}
