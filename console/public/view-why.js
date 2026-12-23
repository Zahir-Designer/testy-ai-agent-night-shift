// Why TESTY: the story in three parts, the three facts of the newest shift, how TESTY solves it and what it saves.
import { h, setScreen } from './dom.js'
import { watchOverview } from './feed.js'
import { band, hero, stats } from './hero.js'
import { icon } from './icons.js'
import { storyBand } from './story.js'
import { WHY_STORY } from './story-words.js'
import { GOOD_TO_KNOW, SAVES, SOLVE, WHY_SUBTITLE, WHY_TITLE } from './why-words.js'
import { whyFactsOf } from './why-facts.js'

function solveCard() {
  return h('div', { class: 'card' }, h('h2', null, SOLVE.title), h('p', { class: 'sub' }, SOLVE.sub),
    h('div', { class: 'rows steps-wide' }, SOLVE.steps.map(step => h('div', { class: 'item' }, h('strong', null, icon(step.icon), step.name), h('span', null, step.text)))))
}

function savesCard() {
  const { study } = SAVES
  return h('div', { class: 'card' }, h('h2', null, SAVES.title), h('p', { class: 'sub' }, SAVES.sub),
    h('table', { class: 'versus' },
      h('thead', null, h('tr', null, SAVES.headings.map(text => h('th', { scope: 'col' }, text)))),
      h('tbody', null, SAVES.rows.map(([job, byHand, withTesty]) => h('tr', null, h('th', { scope: 'row' }, job), h('td', null, byHand), h('td', null, withTesty))))),
    h('p', { class: 'source' }, study.before, h('a', { href: study.href, target: '_blank', rel: 'noopener noreferrer' }, study.link), study.after))
}

function knowCard() {
  return h('div', { class: 'card' }, h('div', { class: 'next bare' },
    h('span', null, h('strong', null, GOOD_TO_KNOW.title), h('br'), h('span', { class: 'muted' }, GOOD_TO_KNOW.text)),
    h('a', { class: 'btn', href: '#/guide' }, GOOD_TO_KNOW.button)))
}

export function whyView(root) {
  const facts = h('div')
  setScreen(root, hero(WHY_TITLE, WHY_SUBTITLE), facts, storyBand(WHY_STORY), band('pad', solveCard(), savesCard(), knowCard()))
  // With no shift there are no facts, so the strip is left out.
  return watchOverview(data => {
    if (!data) return
    const items = whyFactsOf(data.latest)
    facts.replaceChildren(...(items ? [stats(items)] : []))
  })
}
