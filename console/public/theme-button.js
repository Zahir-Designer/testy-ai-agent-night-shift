// The button that switches between the light and the dark theme. theme.js (loaded in the head) does the real work.
import { h } from './dom.js'
import { icon, setIcon } from './icons.js'

export function themeButton() {
  const picture = icon('sun')
  const button = h('button', { class: 'btn square', type: 'button', id: 'theme' }, picture)
  const show = () => {
    const dark = window.testyTheme.isDark()
    setIcon(picture, dark ? 'moon' : 'sun')
    button.setAttribute('aria-label', dark ? 'Switch to the light theme' : 'Switch to the dark theme')
  }
  button.addEventListener('click', () => window.testyTheme.choose(window.testyTheme.isDark() ? 'light' : 'dark'))
  window.addEventListener('testy-theme', show)
  show()
  return button
}
