// The testing guide: what you have, the steps for each choice, connecting your tools once, and what a result means.
// The words are in guide-words.js; this file only draws them.
import { h, setScreen } from './dom.js'
import { band, hero } from './hero.js'
import { icon } from './icons.js'
import { CHOOSE, CONNECT, GUIDES, GUIDE_SUBTITLE, GUIDE_TITLE, MEANING, STEPS_FOOT, TOOLS } from './guide-words.js'
import { copyText } from './send-out.js'
import { stateMark } from './state.js'

// A sentence with `code` in backticks: the code part is drawn as code, all of it as text.
function withCode(sentence) {
  return sentence.split('`').map((part, index) => (index % 2 === 1 ? h('code', null, part) : part))
}

function example(step) {
  return h('div', { class: 'eg' }, h('b', null, step.label), step.example,
    step.copy ? h('button', { class: 'btn', type: 'button', onclick: () => copyText(step.example) }, icon('copy'), step.copy) : null)
}

function stepItem(step, index) {
  return h('li', null, h('span', { class: 'n' }, String(index + 1)), h('div', null, h('strong', null, step.title), h('p', null, step.text)), example(step))
}

function stepsCard(key) {
  const guide = GUIDES[key]
  return h('div', { class: 'card', id: 'steps' },
    h('h2', null, `${guide.title}, step by step`),
    h('div', { class: 'need' }, h('span', null, h('b', null, 'You need:'), ` ${guide.need}`), h('span', null, h('b', null, 'You do not need:'), ` ${guide.skip}`)),
    h('ol', { class: 'steps' }, guide.steps.map(stepItem)),
    h('div', { class: 'next' }, h('span', { class: 'muted' }, STEPS_FOOT), h('a', { class: 'btn primary', href: guide.href }, guide.open)))
}

function chooser(onPick) {
  const buttons = Object.entries(GUIDES).map(([key, guide]) => h('button', { class: 'btn choice', type: 'button', 'data-guide': key, 'aria-pressed': String(key === 'website'), onclick: () => onPick(key) },
    icon(guide.icon), h('span', null, h('strong', null, guide.have), h('small', null, guide.gives))))
  return { buttons, card: h('div', { class: 'card' }, h('h2', null, CHOOSE.title), h('p', { class: 'sub' }, CHOOSE.sub), h('div', { class: 'pick' }, buttons)) }
}

function toolItem(tool) {
  return h('li', null,
    h('img', { src: `/logos/${tool.logo}`, alt: '', width: '40', height: '40' }),
    h('div', null, h('strong', null, tool.name, h('small', null, tool.why)), h('ol', null, tool.steps.map(step => h('li', null, withCode(step))))),
    h('div', { class: 'links' },
      tool.links.map(([name, address]) => h('a', { href: address, target: '_blank', rel: 'noopener noreferrer' }, name, icon('arrow-up-right'))),
      tool.copy ? h('button', { type: 'button', onclick: () => copyText(tool.copy) }, CONNECT.copyCommand, icon('copy')) : null))
}

function connectCard() {
  return h('div', { class: 'card' }, h('h2', null, CONNECT.title), h('p', { class: 'sub' }, CONNECT.sub),
    h('ul', { class: 'setup' }, TOOLS.map(toolItem)),
    h('div', { class: 'next' }, h('span', { class: 'muted' }, CONNECT.foot), h('a', { class: 'btn', href: '#/setup' }, CONNECT.button)))
}

function meaningCard() {
  return h('div', { class: 'card wide' }, h('h2', null, MEANING.title), h('p', { class: 'sub' }, MEANING.sub),
    h('div', { class: 'rows' }, MEANING.rows.map(row => h('div', { class: 'item' }, h('strong', null, stateMark(row.state, row.kind)), h('span', null, row.what), h('span', null, row.next)))))
}

export function guideView(root) {
  const stepsHost = h('div', null, stepsCard('website'))
  const pick = chooser(key => {
    for (const button of pick.buttons) button.setAttribute('aria-pressed', String(button.dataset.guide === key))
    stepsHost.replaceChildren(stepsCard(key))
  })
  setScreen(root, hero(GUIDE_TITLE, GUIDE_SUBTITLE), band('pad', pick.card, stepsHost, connectCard(), meaningCard()))
}
