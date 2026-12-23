// "Connected tools" on the Overview: the real state of each tool from /api/setup, and Check again.
// Omega and Playwright come with TESTY and have no check, so they are Included, never Connected.
import { api } from './api.js'
import { h, notice } from './dom.js'
import { icon } from './icons.js'
import { poll } from './poll.js'
import { stateMark } from './state.js'

const TOOLS = [
  { name: 'Tirion', check: 'Tirion', logo: 'tirion.png', job: 'Writes every repair' },
  { name: 'Omega', included: true, logo: 'omega.png', job: 'Runs the agents in order' },
  { name: 'SonarQube', check: 'SonarQube', logo: 'sonarqube.png', job: 'Checks every repair' },
  { name: 'GitHub', check: 'GitHub', logo: 'github.png', job: 'Holds the pull requests' },
  { name: 'Playwright', included: true, logo: 'playwright.svg', job: 'Runs each test' },
  { name: 'Chrome', check: 'Chrome', logo: 'chrome.png', job: 'Opens the pages' },
  { name: 'Node', check: 'Node', icon: 'wrench', job: 'Runs TESTY itself' }
]

const CHECKING = 'Checking this computer. Tirion, SonarQube and GitHub are asked for real, so this can take a few seconds…'

// `checks` is null while the answer is on its way, else the list from /api/setup (empty when it could not be read).
// A tool shows the check's own explanation (`note`) only when it needs something; a connected tool shows none.
export function toolState(tool, checks) {
  if (tool.included) return { text: 'Included', kind: 'good', note: '' }
  if (checks === null) return { text: 'Checking', kind: 'idle', note: '' }
  const check = checks.find(item => item.name === tool.check)
  if (!check) return { text: 'Not checked', kind: 'unsure', note: '' }
  if (check.ready) return { text: 'Connected', kind: 'good', note: '' }
  if (check.optional) return { text: 'Not set up', kind: 'unsure', note: check.message ?? '' }
  return { text: 'Needs a step', kind: 'bad', note: check.message ?? '' }
}

function picture(tool) {
  if (tool.logo) return h('img', { src: `/logos/${tool.logo}`, alt: '', width: '40', height: '40' })
  return h('span', { class: 'logo-icon' }, icon(tool.icon))
}

function toolTile(tool, checks) {
  const state = toolState(tool, checks)
  return h('div', { class: 'tool' }, picture(tool),
    h('div', null, h('strong', null, tool.name), h('small', null, tool.job)),
    stateMark(state.text, state.kind),
    state.note ? h('p', { class: 'note' }, state.note) : null)
}

function summary(checks, error) {
  if (error) return notice('bad', h('strong', null, 'TESTY could not check this computer'), h('p', null, error.message))
  if (checks === null) return h('p', { class: 'muted', role: 'status' }, CHECKING)
  const blocking = checks.filter(check => !check.ready && !check.optional)
  if (blocking.length === 0) return notice('good', h('strong', null, 'Everything needed for a shift is ready.'))
  return notice('warn', h('strong', null, `${blocking.length} ${blocking.length === 1 ? 'thing' : 'things'} to do before a shift can run`), h('p', null, blocking.map(check => check.name).join(', ')))
}

// Opening or refreshing the page reuses the last answer about Tirion's sign-in, which is a slow real call;
// only Check again asks it afresh.
export function toolsCard(scope) {
  const grid = h('div', { class: 'grid' })
  const result = h('div', { class: 'stack', 'aria-live': 'polite' })
  const again = h('button', { class: 'btn secondary', type: 'button', id: 'again', onclick: () => start(true) }, 'Check again')
  const card = h('div', { class: 'card', id: 'tools', tabindex: '-1' },
    h('div', { class: 'row-between' }, h('div', null, h('h2', null, 'Connected tools'), h('p', { class: 'sub' }, 'These are the tools TESTY works with on this computer.')), again),
    result, grid)

  const show = (checks, error) => {
    again.disabled = checks === null
    grid.replaceChildren(...TOOLS.map(tool => toolTile(tool, checks)))
    result.replaceChildren(summary(checks, error))
  }

  let stopPolling = () => {}
  function start(fresh) {
    stopPolling()
    show(null, null)
    stopPolling = poll({
      load: () => (fresh ? api('/api/setup/recheck', {}) : api('/api/setup')),
      render: (data, error) => show(data?.checks ?? (error ? [] : null), error)
    })
  }
  scope.add(() => stopPolling())
  start(false)
  return card
}
