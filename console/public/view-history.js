// History: every shift and test on this computer, newest first, with a search by name and filters for the type and the
// last 7 or 30 days. The count always says how many of all are shown. Each row opens its result.
import { h, setScreen } from './dom.js'
import { watchOverview } from './feed.js'
import { band, hero } from './hero.js'
import { dateMinutes } from './format.js'
import { PERIOD_FILTERS, TYPE_FILTERS, filterRows, rowsOf } from './history-rows.js'
import { icon } from './icons.js'
import { shareHistoryButton } from './share-history.js'
import { countWords } from './share-text.js'
import { stateMark } from './state.js'

const TYPE_ICON = { shift: 'moon-stars', website: 'globe', project: 'folder' }

function rowLink(row) {
  return h('a', { class: 'item row-link', href: row.href },
    h('strong', null, icon(TYPE_ICON[row.type] ?? 'file-text'), row.name),
    h('span', null, `${dateMinutes(row.createdAt)}. ${row.detail}`),
    stateMark(row.status, row.kind))
}

function chooser(label, iconName, options) {
  const select = h('select', { 'aria-label': label }, options.map(option => h('option', { value: option.id }, option.label)))
  return { select, element: h('label', { class: 'pick-filter' }, icon(iconName), select, icon('caret-down')) }
}

export function historyView(root) {
  let all = []
  let shown = []
  const search = h('input', { type: 'search', id: 'history-search', placeholder: 'Search by name', 'aria-label': 'Search history', autocomplete: 'off' })
  const type = chooser('Type', 'funnel-simple', TYPE_FILTERS)
  const period = chooser('Time', 'calendar-blank', PERIOD_FILTERS)
  const list = h('div', { class: 'list' })
  const count = h('p', { class: 'muted', role: 'status' })

  function draw() {
    shown = filterRows(all, { type: type.select.value, period: period.select.value, query: search.value })
    list.replaceChildren(...shown.map(rowLink))
    count.textContent = countWords(shown.length, all.length)
  }

  const share = shareHistoryButton(() => ({ rows: shown, total: all.length }))
  setScreen(root, hero('History', 'Every test and shift on this computer.', share),
    h('section', { class: 'band filters' },
      h('div', { class: 'search' }, icon('magnifying-glass'), search), type.element, h('span', { class: 'sp' }), period.element),
    band('list-band', list),
    band('count', count))
  for (const control of [search, type.select, period.select]) control.addEventListener('input', draw)
  return watchOverview(data => {
    if (!data) return
    all = rowsOf(data)
    draw()
  })
}
