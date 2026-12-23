// The frame around every screen: the left menu, the top bar and the page column. It is built once and never redrawn.
import { h } from './dom.js'
import { buildMenu } from './menu.js'
import { buildNowCard } from './now-card.js'
import { createScope } from './scope.js'
import { buildTopbar } from './topbar.js'

// The logo has white letters for the dark theme and dark letters for the light one; a narrow menu shows only the cup.
const LOGOS = [['on-light', 'testy-on-light.svg', 80], ['on-dark', 'testy-on-dark.svg', 80], ['cup', 'testy-cup.svg', 26]]
const brand = () => h('a', { class: 'brand', href: '#/', 'aria-label': 'TESTY, overview' },
  LOGOS.map(([use, file, width]) => h('img', { class: use, src: `/logos/${file}`, alt: '', width: String(width) })))

// Returns the <main> element the router draws into, and the function that marks the open screen in the menu.
export function mountShell(host) {
  const scope = createScope()
  const menu = buildMenu(scope)
  const main = h('main', { class: 'col', id: 'main', tabindex: '-1' }, h('p', { class: 'page' }, 'Loading TESTY…'))
  // The address after # picks the screen, so the skip link moves focus instead of changing the address.
  const skip = h('a', { class: 'skip', href: '#main', onclick: event => {
    event.preventDefault()
    main.focus()
  } }, 'Skip to the content')
  host.replaceChildren(skip, h('div', { class: 'app' },
    h('aside', { class: 'side' },
      brand(),
      menu.nav,
      buildNowCard(scope)),
    h('div', { class: 'main' }, buildTopbar(scope), main)))
  return { main, markNavigation: menu.mark }
}
