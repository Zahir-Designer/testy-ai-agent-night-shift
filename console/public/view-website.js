// Test a website: the address, what to do, what should appear, and a confirmation that the person may test the site.
import { api } from './api.js'
import { boxLine, growingBox } from './box.js'
import { checkbox, h, notice, setScreen } from './dom.js'
import { refreshOverview } from './feed.js'
import { band, guideLink, hero } from './hero.js'
import { whenOverviewLoads } from './overview-screen.js'
import { startButton } from './start-button.js'
import { storyBand } from './story.js'
import { WEBSITE_STORY } from './story-words.js'

const RULES = [
  'Only http and https addresses are accepted.',
  'TESTY never stores passwords, and it cannot sign in. Test a page that needs no sign-in.',
  'The test runs in Chrome, and Chrome is allowed to reach only the one site you name.',
  'Runs are spaced out, and the number of repetitions is limited, so the site is never hit in a burst.',
  'Tirion is an AI model. It receives the address and the words you write here, so do not write anything private.'
]

function formLines(limits) {
  return [
    boxLine('url', 'Website', h('input', { type: 'url', id: 'url', name: 'url', required: true, maxlength: limits.website.urlChars, placeholder: 'https://yourshop.com/pricing', autocomplete: 'off', 'aria-describedby': 'url-hint' }), 'The page where the test starts.', true),
    boxLine('goal', 'What to do', growingBox({ id: 'goal', name: 'goal', required: true, maxlength: limits.website.goalChars, placeholder: 'Choose the yearly plan', 'aria-describedby': 'goal-hint' }), 'In plain words, for example: "Open the pricing page, then choose the yearly plan."', true),
    boxLine('expected', 'Should appear', growingBox({ id: 'expected', name: 'expected', required: true, maxlength: limits.website.expectedChars, placeholder: 'A yearly price and a Buy button', 'aria-describedby': 'expected-hint' }), 'For example: "The page shows a yearly price and a Buy button."', true)
  ]
}

function websiteForm(limits, scope) {
  const problem = h('div', { id: 'problem' })
  const value = id => document.getElementById(id).value
  const submit = async event => {
    event.preventDefault()
    problem.replaceChildren()
    try {
      const { id } = await api('/api/website-tests', { url: value('url'), goal: value('goal'), expected: value('expected'), confirmed: document.getElementById('allowed').checked })
      refreshOverview()
      location.hash = `#/job/${id}`
    } catch (failure) {
      problem.replaceChildren(notice('bad', h('strong', null, 'TESTY cannot start this yet'), h('p', null, failure.message)))
    }
  }
  return h('form', { class: 'box', id: 'website-form', onsubmit: submit }, ...formLines(limits),
    h('div', { class: 'end permit' },
      h('div', { class: 'permission' }, checkbox('allowed', 'I am allowed to test this website.'), h('p', { class: 'hint' }, 'Only test a site that is yours, or that you have permission to test.')),
      startButton(scope, { label: 'Write my test', id: 'write', submit: true })),
    problem)
}

function rulesCard() {
  return h('div', { class: 'card', 'aria-labelledby': 'rules' },
    h('h2', { id: 'rules' }, 'What TESTY does and does not do'),
    h('p', { class: 'sub' }, 'An address alone cannot tell TESTY what "correct" means. So you say what to do, and what should appear when it works. Tirion writes a Playwright test from that, and you read it before anything runs.'),
    h('ul', { class: 'needs' }, RULES.map(text => h('li', null, text))))
}

function whyCard() {
  return h('div', { class: 'next bare' },
    h('span', { class: 'muted' }, 'Want to know how TESTY repairs flaky tests too?'),
    h('a', { class: 'btn', href: '#/why' }, 'Why TESTY'))
}

export function websiteView(root) {
  return whenOverviewLoads(root, (data, scope) => setScreen(root,
    hero('Test a website', 'Paste a link and say what should happen. You read the test before it runs.', guideLink()),
    band('', websiteForm(data.limits, scope)),
    storyBand(WEBSITE_STORY),
    band('pad', rulesCard(), whyCard())))
}
