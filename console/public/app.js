// The router: one screen per address after the #, each a small module that draws itself into <main>.
import { h, setPage } from './dom.js'
import { keepLatestReportCurrent } from './latest-report.js'
import { jobView } from './view-job.js'
import { liveView } from './view-live.js'
import { morningView } from './view-morning.js'
import { projectView } from './view-project.js'
import { sampleView } from './view-sample.js'
import { setupView } from './view-setup.js'
import { startView } from './view-start.js'
import { websiteView } from './view-website.js'

const ID = '([A-Za-z0-9][A-Za-z0-9._-]{0,99})'

// Each line: an address pattern, the screen, the navigation item it belongs to, and the page title.
const ROUTES = [
  [/^\/?$/, startView, 'start', 'Start'],
  [/^\/sample$/, sampleView, 'start', 'Try the sample app'],
  [/^\/website$/, websiteView, 'start', 'Test a website'],
  [/^\/project$/, projectView, 'start', 'Test my project'],
  [/^\/setup$/, setupView, 'setup', 'Setup'],
  [new RegExp(`^/shift/${ID}$`), liveView, 'start', 'Live shift'],
  [new RegExp(`^/shift/${ID}/report$`), morningView, 'start', 'Morning report'],
  [new RegExp(`^/job/${ID}$`), jobView, 'start', 'Test result']
]

const main = document.getElementById('main')
let stopScreen = null

function markNavigation(name) {
  for (const link of document.querySelectorAll('nav a')) {
    if (link.dataset.nav === name) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
}

function notFound() {
  setPage(main, h('h1', null, 'There is no such page'), h('p', null, h('a', { href: '#/' }, 'Go back to the start')))
}

// A new screen starts at the top, not where the last one was scrolled to. Focus still moves to the main area, without
// scrolling, so a screen reader starts reading the new screen.
function startAtTop() {
  window.scrollTo(0, 0)
  main.focus({ preventScroll: true })
}

function show() {
  stopScreen?.()
  stopScreen = null
  const path = location.hash.replace(/^#/, '')
  for (const [pattern, screen, nav, title] of ROUTES) {
    const match = pattern.exec(path)
    if (!match) continue
    markNavigation(nav)
    document.title = `${title} · TESTY`
    stopScreen = screen(main, match.slice(1)) ?? null
    startAtTop()
    return
  }
  markNavigation('')
  notFound()
  startAtTop()
}

window.addEventListener('hashchange', show)
show()
keepLatestReportCurrent(document.getElementById('latest-report'))
