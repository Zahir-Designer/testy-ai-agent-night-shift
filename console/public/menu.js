// The left menu. Below 1000 px wide only the icons show, and each link keeps its name for screen readers.
import { h } from './dom.js'
import { watchBusy } from './feed.js'
import { icon } from './icons.js'

const MENU = [
  { id: 'overview', href: '#/', icon: 'house', label: 'Overview' },
  { id: 'why', href: '#/why', icon: 'lightbulb', label: 'Why TESTY' },
  { id: 'guide', href: '#/guide', icon: 'book-open', label: 'Testing guide' },
  { heading: 'Test' },
  { id: 'website', href: '#/website', icon: 'globe', label: 'Test a website' },
  { id: 'project', href: '#/project', icon: 'folder', label: 'Test my project' },
  { id: 'sample', href: '#/sample', icon: 'flask', label: 'Run the sample app' },
  { heading: 'Results' },
  { id: 'running', href: '#/running', icon: 'pulse', label: 'Running now', showsBusy: true },
  { id: 'history', href: '#/history', icon: 'list-bullets', label: 'History' },
  { id: 'report', href: '#/report', icon: 'file-text', label: 'Report' }
]

export function buildMenu(scope) {
  const dot = h('i', { class: 'dot', hidden: true, 'aria-hidden': 'true' })
  const link = item => h('a', { href: item.href, 'data-nav': item.id, title: item.label },
    icon(item.icon), h('span', { class: 'label' }, item.label), item.showsBusy ? dot : null)
  const nav = h('nav', { class: 'menu', 'aria-label': 'Main' },
    MENU.map(item => (item.heading ? h('small', null, item.heading) : link(item))))

  scope.add(watchBusy(busy => { dot.hidden = !busy }))

  // Marks the link of the screen that is open. A name that is in no link marks none.
  const mark = name => {
    for (const anchor of nav.querySelectorAll('a')) {
      if (anchor.dataset.nav === name) anchor.setAttribute('aria-current', 'page')
      else anchor.removeAttribute('aria-current')
    }
  }
  return { nav, mark }
}
