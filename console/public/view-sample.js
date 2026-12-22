// Try the sample app: start a shift on the bundled expense app. The click is the only thing that starts it.
import { api } from './api.js'
import { h, notice, setPage, showLoadError } from './dom.js'
import { poll } from './poll.js'

function presetCard(preset, key, busy, onStart) {
  return h('div', { class: 'panel' },
    h('h3', null, preset.title),
    h('p', null, preset.summary),
    h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', id: `start-${key}`, disabled: busy, onclick: () => onStart(key) }, `Start: ${preset.title}`)))
}

function draw(root, data, error) {
  if (error) return showLoadError(root, error)
  const problem = h('div', { id: 'problem' })
  const start = async key => {
    problem.replaceChildren()
    try {
      const { id } = await api('/api/shifts', { preset: key, confirmed: true })
      location.hash = `#/shift/${id}`
    } catch (failure) {
      problem.replaceChildren(notice('bad', h('strong', null, 'The shift did not start'), h('p', null, failure.message)))
    }
  }
  setPage(root,
    h('div', { class: 'stack' },
      h('h1', null, 'Try the sample app'),
      h('p', { class: 'lead' }, 'TESTY hunts three unreliable browser tests in a small expense app: it runs each one many times, works out why it fails, asks Tirion to repair the test in a separate copy, and then breaks the app on purpose to check the repair still catches it.')),
    notice('info', h('strong', null, 'The faults are on purpose'), h('p', null, 'The sample tests contain faults that were placed there so that TESTY has something real to find. One test is correct and the app is the thing that is broken: TESTY must report that, and must not edit the test.')),
    h('div', { class: 'stack-lg' }, Object.entries(data.presets).map(([key, preset]) => presetCard(preset, key, Boolean(data.busy), start))),
    data.busy ? notice('warn', h('strong', null, 'TESTY is busy'), h('p', null, 'Another job is running. Open it from the start screen, or wait for it to finish.')) : null,
    problem,
    notice('good', h('strong', null, 'Publishing stays off'), h('p', null, 'No branch is pushed and no pull request is opened from this screen. To open draft pull requests, start a shift in the terminal with --publish, as the README explains.')))
}

export function sampleView(root) {
  return poll({ load: () => api('/api/overview'), render: (data, error) => draw(root, data, error) })
}
