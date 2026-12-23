// The router: one screen per address after the #, each a small module that draws itself into <main>.
import { h, setPage } from './dom.js'
import { currentOverview, watchOverview } from './feed.js'
import { mountShell } from './shell.js'
import { guideView } from './view-guide.js'
import { historyView } from './view-history.js'
import { jobView } from './view-job.js'
import { latestReportView } from './view-latest-report.js'
import { liveView } from './view-live.js'
import { morningView } from './view-morning.js'
import { overviewView, toolsView } from './view-overview.js'
import { projectView } from './view-project.js'
import { runningView } from './view-running.js'
import { sampleView } from './view-sample.js'
import { websiteView } from './view-website.js'
import { whyView } from './view-why.js'

const ID = '([A-Za-z0-9][A-Za-z0-9._-]{0,99})'

// Sharing now opens from the Share button of the report and of the history. The old address goes to the history.
function sharedAddress() {
  location.replace('#/history')
}

// A shift or a job that is running now belongs to "Running now"; every other one is a result, so it belongs to History.
const workNav = ([id]) => (currentOverview()?.busy?.id === id ? 'running' : 'history')

// Each line: an address pattern, the screen, the menu item it belongs to (a name, or a function of the address
// parts), and the page title. Setup and every old address keep working.
const ROUTES = [
  [/^\/?$/, overviewView, 'overview', 'Overview'],
  [/^\/setup$/, toolsView, 'overview', 'Setup'],
  [/^\/why$/, whyView, 'why', 'Why TESTY'],
  [/^\/guide$/, guideView, 'guide', 'Testing guide'],
  [/^\/website$/, websiteView, 'website', 'Test a website'],
  [/^\/project$/, projectView, 'project', 'Test my project'],
  [/^\/sample$/, sampleView, 'sample', 'Run the sample app'],
  [/^\/running$/, runningView, 'running', 'Running now'],
  [/^\/history$/, historyView, 'history', 'History'],
  [/^\/report$/, latestReportView, 'report', 'Report'],
  [/^\/share$/, sharedAddress, 'history', 'History'],
  [new RegExp(`^/shift/${ID}$`), liveView, workNav, 'Live shift'],
  [new RegExp(`^/shift/${ID}/report$`), morningView, 'report', 'Morning report'],
  [new RegExp(`^/job/${ID}$`), jobView, workNav, 'Test result']
]

const { main, markNavigation } = mountShell(document.getElementById('app'))
let stopScreen = null
let currentNav = () => ''

function markCurrent() {
  markNavigation(currentNav())
}

function notFound() {
  setPage(main, h('h1', null, 'There is no such page'), h('p', null, h('a', { href: '#/' }, 'Go back to the overview')))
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
    const parts = match.slice(1)
    currentNav = () => (typeof nav === 'function' ? nav(parts) : nav)
    markCurrent()
    document.title = `${title} · TESTY`
    stopScreen = screen(main, parts) ?? null
    startAtTop()
    return
  }
  currentNav = () => ''
  markCurrent()
  notFound()
  startAtTop()
}

window.addEventListener('hashchange', show)
// What is running decides the menu mark of a shift or job screen, so the mark is made again when the overview changes.
watchOverview(data => {
  if (data) markCurrent()
})
show()
