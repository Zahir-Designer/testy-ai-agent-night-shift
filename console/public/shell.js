// The frame around every screen: the left menu, the top bar and the page column. It is built once and never redrawn.
import { h } from './dom.js'
import { icon } from './icons.js'
import { buildMenu } from './menu.js'
import { buildNowCard } from './now-card.js'
import { createScope } from './scope.js'
import { buildTopbar } from './topbar.js'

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
      h('a', { class: 'brand', href: '#/', 'aria-label': 'TESTY, overview' }, icon('moon-stars'), h('span', { class: 'label' }, 'TESTY')),
      menu.nav,
      buildNowCard(scope)),
    h('div', { class: 'main' }, buildTopbar(scope), main)))
  return { main, markNavigation: menu.mark }
}
