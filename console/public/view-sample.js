// Run the sample app: start a shift on the bundled expense app. The click is the only thing that starts it.
import { api } from './api.js'
import { h, notice, setScreen } from './dom.js'
import { refreshOverview } from './feed.js'
import { band, hero } from './hero.js'
import { whenOverviewLoads } from './overview-screen.js'
import { startButton } from './start-button.js'

function presetCard(preset, key, onStart, scope) {
  return h('div', { class: 'pick' },
    h('h3', null, preset.title),
    h('p', null, preset.summary),
    startButton(scope, { label: `Start: ${preset.title}`, id: `start-${key}`, onStart: () => onStart(key) }))
}

function showSample(root, data, scope) {
  const problem = h('div', { id: 'problem', 'aria-live': 'polite' })
  const start = async key => {
    problem.replaceChildren()
    try {
      const { id } = await api('/api/shifts', { preset: key, confirmed: true })
      refreshOverview()
      location.hash = `#/shift/${id}`
    } catch (failure) {
      problem.replaceChildren(notice('bad', h('strong', null, 'The shift did not start'), h('p', null, failure.message)))
    }
  }
  setScreen(root,
    hero('Run the sample app', 'A small expense app with flaky tests, ready to try.'),
    band('pad',
      h('div', { class: 'card' },
        h('h2', null, 'Pick how long to run'),
        h('p', { class: 'sub' }, 'TESTY hunts three unreliable browser tests in a small expense app: it runs each one many times, works out why it fails, asks Tirion to repair the test in a separate copy, and then breaks the app on purpose to check the repair still catches it.'),
        h('div', { class: 'picks' }, Object.entries(data.presets).map(([key, preset]) => presetCard(preset, key, start, scope))),
        problem),
      notice('info', h('strong', null, 'The faults are on purpose'), h('p', null, 'The sample tests contain faults that were placed there so that TESTY has something real to find. One test is correct and the app is the thing that is broken: TESTY must report that, and must not edit the test.')),
      notice('good', h('strong', null, 'Publishing stays off'), h('p', null, 'No branch is pushed and no pull request is opened from this screen. To open draft pull requests, start a shift in the terminal with --publish, as the README explains.'))))
}

export function sampleView(root) {
  return whenOverviewLoads(root, (data, scope) => showSample(root, data, scope))
}
