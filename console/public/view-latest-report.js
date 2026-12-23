// `#/report`: the morning report of the newest shift, or a plain page when no shift has run yet.
import { h, setScreen } from './dom.js'
import { band, hero } from './hero.js'
import { morningView } from './view-morning.js'
import { whenOverviewLoads } from './overview-screen.js'

function noShiftYet(root) {
  setScreen(root, hero('Morning report', 'What was repaired, the proof, and what needs you.'),
    band('pad', h('div', { class: 'card' },
      h('h2', null, 'There is no report yet'),
      h('p', { class: 'sub' }, 'A report is written by a shift on the sample app. Start one, and its report will open here.'),
      h('div', { class: 'row' }, h('a', { class: 'btn primary', href: '#/sample' }, 'Run the sample app')))))
}

export function latestReportView(root) {
  let stopReport = () => {}
  const stopWaiting = whenOverviewLoads(root, data => {
    const newest = data.shifts[0]
    if (newest) stopReport = morningView(root, [newest.id])
    else noShiftYet(root)
  })
  return () => {
    stopWaiting()
    stopReport()
  }
}
