// "Agents" on the Overview: the five agents of the newest shift, what each did, and its state.
import { api } from './api.js'
import { h } from './dom.js'
import { plainText } from './format.js'
import { icon } from './icons.js'
import { stateMark } from './state.js'

const AGENT_ICONS = {
  investigator: 'magnifying-glass',
  fixer: 'wrench',
  verifier: 'shield-check',
  publisher: 'git-pull-request',
  gatekeeper: 'seal-check'
}
const STAGE_STATE = { done: ['Done', 'good'], working: ['Working', 'live'], waiting: ['Waiting', 'idle'] }

function agentRow(stage) {
  const [text, kind] = STAGE_STATE[stage.state] ?? [stage.state, 'unsure']
  return h('div', { class: 'item' },
    h('strong', null, icon(AGENT_ICONS[stage.id] ?? 'pulse'), stage.name),
    h('span', null, plainText(stage.result || stage.does)),
    stateMark(text, kind))
}

// Returns { element, show(latest) }. `show` asks for the shift again only when its facts have changed.
export function agentsCard(scope) {
  const rows = h('div', { class: 'rows' })
  const element = h('div', { class: 'card' }, h('h2', null, 'Agents'), h('p', { class: 'sub' }, 'They work one after another in every round.'), rows)
  let shownKey = null
  let ticket = 0
  scope.add(() => { ticket += 1 })

  const say = text => rows.replaceChildren(h('p', { class: 'muted' }, text))

  function show(latest) {
    const key = latest ? [latest.id, latest.status, latest.roundsFinished, latest.workingMs].join('|') : ''
    if (key === shownKey) return
    shownKey = key
    if (!latest) return say('No shift has run yet, so there are no agents to show.')
    const mine = ++ticket
    api(`/api/shifts/${encodeURIComponent(latest.id)}`)
      .then(({ live }) => {
        if (mine === ticket) rows.replaceChildren(...live.stages.map(agentRow))
      })
      .catch(error => {
        shownKey = null
        if (mine === ticket) say(`The agents could not be read: ${error.message}`)
      })
  }
  return { element, show }
}
