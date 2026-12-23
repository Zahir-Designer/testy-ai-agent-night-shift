// The live shift: five agents as stages, what is happening now, how long it has worked unattended, and the log.
import { api } from './api.js'
import { h, notice, setPage, showLoadError } from './dom.js'
import { currentOverview } from './feed.js'
import { SHIFT_STATUS, dateTime, duration, plainText, plural } from './format.js'
import { poll } from './poll.js'
import { createScope } from './scope.js'
import { startedLine } from './shift-name.js'
import { startButton } from './start-button.js'
import { pill } from './state.js'

const STAGE_STATE = { done: ['Done', 'good'], working: ['Working now', 'live'], waiting: ['Waiting', 'idle'] }

function stageCard(stage, index) {
  const [text, kind] = STAGE_STATE[stage.state]
  return h('li', { class: `stage ${stage.state}` },
    h('h3', null, `${index + 1}. ${stage.name}`),
    pill(text, kind),
    h('p', null, stage.does),
    stage.result ? h('p', { class: 'latest' }, stage.result) : null)
}

function facts(live) {
  const rows = [
    ['Working unattended', duration(live.elapsed.workingMs)],
    ['Shift budget', duration(live.elapsed.budgetMs)],
    ['Downtime (not counted)', duration(live.elapsed.downtimeMs)],
    ['Round', live.round ? `${live.round.n}${live.round.of ? ` of ${live.round.of}` : ''}` : 'not started']
  ]
  return h('dl', { class: 'facts' }, rows.map(([name, value]) => h('div', { class: 'fact' }, h('dt', null, name), h('dd', null, value))))
}

// Whether the log shows the workflow engine's own bookkeeping lines. It is kept here so the choice survives the
// screen being drawn again while the shift runs.
let showTechnical = false

function logText(log) {
  const shown = showTechnical ? log : log.filter(entry => !entry.technical)
  return shown.length > 0 ? shown.map(entry => `${dateTime(entry.at)}  ${entry.role.padEnd(12)}  ${plainText(entry.message)}`).join('\n') : 'Nothing has been logged yet.'
}

function logBlock(log) {
  const block = h('pre', { class: 'log', id: 'log', tabindex: '0', role: 'region', 'aria-label': 'Shift log' }, h('code', null, logText(log)))
  const scrollToEnd = () => { block.scrollTop = block.scrollHeight }
  queueMicrotask(scrollToEnd)
  const hidden = log.filter(entry => entry.technical).length
  const toggle = h('input', { type: 'checkbox', id: 'show-technical', checked: showTechnical, onchange: event => {
    showTechnical = event.target.checked
    block.firstChild.textContent = logText(log)
    scrollToEnd()
  } })
  const label = h('label', { for: 'show-technical' }, `Show technical lines (${plural(hidden, 'line')})`)
  return h('div', { class: 'stack' }, h('div', { class: 'check' }, toggle, label), block)
}

async function act(path, body, problem) {
  problem.replaceChildren()
  try {
    await api(path, body)
    location.reload()
  } catch (failure) {
    problem.replaceChildren(notice('bad', h('strong', null, 'That did not work'), h('p', null, failure.message)))
  }
}

// Only work this console started can be stopped from here. A shift started in the terminal is stopped there.
function stopControl(live, problem) {
  if (live.status !== 'running') return null
  if (currentOverview()?.busy?.canStop === false) return notice('info', h('strong', null, 'Started in the terminal'), h('p', null, 'Stop this shift in the terminal where it runs.'))
  return h('button', { class: 'btn danger', type: 'button', id: 'stop', onclick: () => act('/api/stop', {}, problem) }, 'Stop the shift')
}

function resumeControl(live, problem, scope) {
  if (!['interrupted', 'stopped'].includes(live.status)) return null
  return startButton(scope, { label: 'Resume the shift', id: 'resume', onStart: () => act('/api/shifts', { resumeId: live.id, confirmed: true }, problem) })
}

// The first seconds of a shift, before it has saved anything. The morning report shows the same words.
export function startingWords() {
  return [
    h('h1', null, 'The shift is starting'),
    h('p', { class: 'lead', role: 'status' }, 'This takes a few seconds. The five agents appear here by themselves.')
  ]
}

function drawStarting(root) {
  const problem = h('div', { id: 'problem' })
  setPage(root, h('div', { class: 'stack' }, ...startingWords(), h('div', { class: 'row' }, stopControl({ status: 'running' }, problem)), problem))
}

function draw(root, live, error, scope) {
  if (error) return showLoadError(root, error)
  if (live.starting) return drawStarting(root)
  const problem = h('div', { id: 'problem' })
  const [statusText, kind] = SHIFT_STATUS[live.status] ?? [live.status, '']
  setPage(root,
    h('div', { class: 'stack' },
      h('div', { class: 'row-between' }, h('h1', null, live.title), pill(statusText, kind)),
      h('p', null, startedLine(live)),
      h('p', { class: 'lead', role: 'status' }, plainText(live.activity)),
      h('div', { class: 'row' },
        stopControl(live, problem),
        resumeControl(live, problem, scope),
        h('a', { class: 'btn secondary', href: `#/shift/${live.id}/report` }, 'Open the morning report')),
      problem),
    h('ol', { class: 'stages', 'aria-label': 'The five agents' }, live.stages.map(stageCard)),
    facts(live),
    live.publishing ? null : notice('info', h('strong', null, 'Publishing is off'), h('p', null, 'This shift pushes no branch and opens no pull request.')),
    h('section', { class: 'stack', 'aria-labelledby': 'log-title' }, h('h2', { id: 'log-title' }, 'What happened'), logBlock(live.log)))
}

export function liveView(root, [id]) {
  const scope = createScope()
  const stopPolling = poll({
    load: async () => {
      const { live, starting } = await api(`/api/shifts/${id}`)
      return starting ? { starting: true } : live
    },
    render: (data, error) => {
      scope.clear()
      draw(root, data, error, scope)
    },
    keepGoing: live => live?.starting === true || live?.status === 'running'
  })
  return () => {
    stopPolling()
    scope.clear()
  }
}
