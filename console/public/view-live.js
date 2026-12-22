// The live shift: five agents as stages, what is happening now, how long it has worked unattended, and the log.
import { api } from './api.js'
import { h, notice, pill, setPage, showLoadError } from './dom.js'
import { SHIFT_STATUS, dateTime, duration } from './format.js'
import { poll } from './poll.js'

const STAGE_STATE = { done: ['Done', 'good'], working: ['Working now', 'live'], waiting: ['Waiting', ''] }

function stageCard(stage, index) {
  const [text, kind] = STAGE_STATE[stage.state]
  return h('li', { class: `stage ${stage.state}` },
    h('h3', null, `${index + 1}. ${stage.name}`),
    pill(text, kind),
    h('p', null, stage.does),
    stage.latest ? h('p', { class: 'latest' }, stage.latest.message) : null)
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

function logBlock(log) {
  const text = log.length > 0 ? log.map(entry => `${dateTime(entry.at)}  ${entry.role.padEnd(12)}  ${entry.message}`).join('\n') : 'Nothing has been logged yet.'
  const block = h('pre', { class: 'log', id: 'log', tabindex: '0', role: 'region', 'aria-label': 'Shift log' }, h('code', null, text))
  queueMicrotask(() => { block.scrollTop = block.scrollHeight })
  return block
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

function draw(root, live, error) {
  if (error) return showLoadError(root, error)
  const problem = h('div', { id: 'problem' })
  const [statusText, kind] = SHIFT_STATUS[live.status] ?? [live.status, '']
  const resumable = ['interrupted', 'stopped'].includes(live.status)
  setPage(root,
    h('div', { class: 'stack' },
      h('div', { class: 'row-between' }, h('h1', null, `Shift ${live.id}`), pill(statusText, kind)),
      h('p', { class: 'lead', role: 'status' }, live.activity),
      h('div', { class: 'row' },
        live.status === 'running' ? h('button', { class: 'btn danger', type: 'button', id: 'stop', onclick: () => act('/api/stop', {}, problem) }, 'Stop the shift') : null,
        resumable ? h('button', { class: 'btn', type: 'button', id: 'resume', onclick: () => act('/api/shifts', { resumeId: live.id, confirmed: true }, problem) }, 'Resume the shift') : null,
        h('a', { class: 'btn secondary', href: `#/shift/${live.id}/report` }, 'Open the morning report')),
      problem),
    h('ol', { class: 'stages', 'aria-label': 'The five agents' }, live.stages.map(stageCard)),
    facts(live),
    live.publishing ? null : notice('info', h('strong', null, 'Publishing is off'), h('p', null, 'This shift pushes no branch and opens no pull request.')),
    h('section', { class: 'stack', 'aria-labelledby': 'log-title' }, h('h2', { id: 'log-title' }, 'What happened'), logBlock(live.log)))
}

export function liveView(root, [id]) {
  return poll({
    load: async () => (await api(`/api/shifts/${id}`)).live,
    render: (data, error) => draw(root, data, error),
    keepGoing: live => live?.status === 'running'
  })
}
