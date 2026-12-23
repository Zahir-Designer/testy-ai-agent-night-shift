// Bottom left of the menu: what is running and since when, or that TESTY is free and where the newest result is.
import { startedWords, workName } from './countdown.js'
import { h } from './dom.js'
import { watchOverview } from './feed.js'
import { newestShiftLink } from './newest-shift.js'
import { badge } from './state.js'

function busyCard(busy) {
  return {
    title: [badge('live'), workName(busy)],
    note: `Since ${startedWords(busy.startedAt)}`,
    link: { href: '#/running', label: 'See what is running' }
  }
}

function freeCard(data) {
  const link = newestShiftLink(data.shifts)
  return {
    title: [badge('good'), 'Ready for a new test'],
    note: link ? 'The newest result is one click away.' : 'Nothing has run yet.',
    link
  }
}

export function buildNowCard(scope) {
  const title = h('b')
  const note = h('p')
  const link = h('a', { class: 'btn solid', id: 'now-link' })
  scope.add(watchOverview(data => {
    if (!data) return
    const card = data.busy ? busyCard(data.busy) : freeCard(data)
    title.replaceChildren(...card.title)
    note.textContent = card.note
    link.hidden = !card.link
    if (card.link) {
      link.setAttribute('href', card.link.href)
      link.textContent = card.link.label
    }
  }))
  return h('div', { class: 'foot' }, h('div', { class: 'usage', 'aria-label': 'What is running' }, title, note, link))
}
