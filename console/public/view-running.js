// Running now: opens the work in progress, or says that nothing is running and offers a start.
import { h, setScreen, showLoadError } from './dom.js'
import { watchOverview } from './feed.js'
import { band, hero } from './hero.js'
import { newestShiftLink } from './newest-shift.js'
import { createScope } from './scope.js'

const SUBTITLE = 'One shift runs at a time, so the results stay reliable.'

// A shift has its own screen; a website or project test is a job.
const workAddress = busy => `#/${busy.kind === 'shift' ? 'shift' : 'job'}/${encodeURIComponent(busy.id)}`

function nothingRunning(root, shifts) {
  const latest = newestShiftLink(shifts)
  setScreen(root, hero('Running now', SUBTITLE),
    band('pad', h('div', { class: 'card' },
      h('h2', null, 'Nothing is running right now'),
      h('p', { class: 'sub' }, 'TESTY is free. Start something, or read what has finished.'),
      h('div', { class: 'row starts' },
        h('a', { class: 'btn primary', href: '#/website' }, 'Test a website'),
        h('a', { class: 'btn', href: '#/project' }, 'Test my project'),
        h('a', { class: 'btn', href: '#/sample' }, 'Run the sample app'),
        latest ? h('a', { class: 'btn secondary', href: latest.href }, latest.label) : null))))
}

export function runningView(root) {
  const scope = createScope()
  let drawn = false
  scope.add(watchOverview((data, error) => {
    if (!data) return showLoadError(root, error)
    // The work in progress opens in its own screen, without adding this address to the history.
    if (data.busy) return location.replace(workAddress(data.busy))
    if (drawn) return
    drawn = true
    nothingRunning(root, data.shifts)
  }))
  return scope.clear
}
