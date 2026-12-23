// Setup: the crew's own readiness check, shown as ready or the exact step needed.
import { api } from './api.js'
import { h, notice, pill, setPage, showLoadError } from './dom.js'
import { poll } from './poll.js'

function checkRow(check) {
  const state = check.ready ? pill('Ready', 'good') : pill(check.optional ? 'Not set up (optional)' : 'Not ready', check.optional ? 'warn' : 'bad')
  return h('li', null, h('span', null, h('strong', null, check.name), h('br'), h('span', { class: 'muted' }, check.message)), state)
}

function summary(checks) {
  const blocking = checks.filter(check => !check.ready && !check.optional)
  if (blocking.length === 0) return notice('good', h('strong', null, 'Everything needed for a shift is ready.'))
  return notice('warn', h('strong', null, `${blocking.length} ${blocking.length === 1 ? 'thing' : 'things'} to do before a shift can run`), h('p', null, blocking.map(check => check.name).join(', ')))
}

function draw(root, data, error, again) {
  if (error) return showLoadError(root, error)
  setPage(root,
    h('div', { class: 'stack' },
      h('h1', null, 'Setup'),
      h('p', { class: 'lead' }, 'TESTY needs a few tools on this computer. Each one is either ready, or you are told the exact step to take. No secret is ever shown here.')),
    summary(data.checks),
    h('ul', { class: 'list panel', 'aria-label': 'Tools' }, data.checks.map(checkRow)),
    h('div', null, h('button', { class: 'btn secondary', type: 'button', id: 'again', onclick: again }, 'Check again')))
}

// Opening or refreshing the page reuses the last answer about Tirion's sign-in, which is a slow real call; only "Check again" asks it afresh.
export function setupView(root) {
  let stopPolling = () => {}
  const start = fresh => {
    stopPolling()
    setPage(root, h('h1', null, 'Setup'), h('p', { class: 'muted', role: 'status' }, 'Checking this computer. Tirion, SonarQube and GitHub are asked for real, so this can take a few seconds…'))
    stopPolling = poll({ load: () => (fresh ? api('/api/setup/recheck', {}) : api('/api/setup')), render: (data, error) => draw(root, data, error, () => start(true)) })
  }
  start(false)
  return () => stopPolling()
}
