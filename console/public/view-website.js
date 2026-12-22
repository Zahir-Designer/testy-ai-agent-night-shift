// Test a website: the address, what to do, what should appear, and a confirmation that the person may test the site.
import { api } from './api.js'
import { checkbox, field, h, notice, setPage, showLoadError } from './dom.js'
import { poll } from './poll.js'

const RULES = [
  'Only http and https addresses are accepted.',
  'TESTY never stores passwords, and it cannot sign in. Test a page that needs no sign-in.',
  'The test runs in Chrome, and Chrome is allowed to reach only the one site you name.',
  'Runs are spaced out, and the number of repetitions is limited, so the site is never hit in a burst.',
  'Tirion is an AI model. It receives the address and the words you write here, so do not write anything private.'
]

function formFields(limits) {
  return [
    field('url', 'Web address', h('input', { type: 'url', id: 'url', name: 'url', required: true, maxlength: limits.website.urlChars, placeholder: 'https://example.com/pricing', autocomplete: 'off', 'aria-describedby': 'url-hint' }), 'The page where the test starts.'),
    field('goal', 'What should TESTY do?', h('textarea', { id: 'goal', name: 'goal', required: true, maxlength: limits.website.goalChars, 'aria-describedby': 'goal-hint' }), 'In plain words, for example: "Open the pricing page, then choose the yearly plan."'),
    field('expected', 'What should appear when it works?', h('textarea', { id: 'expected', name: 'expected', required: true, maxlength: limits.website.expectedChars, 'aria-describedby': 'expected-hint' }), 'For example: "The page shows a yearly price and a Buy button."'),
    h('div', { class: 'stack' }, checkbox('allowed', 'I am allowed to test this website.'), h('p', { class: 'hint' }, 'Only test a site that is yours, or that you have permission to test.'))
  ]
}

function draw(root, data, error) {
  if (error) return showLoadError(root, error)
  const problem = h('div', { id: 'problem' })
  const submit = async event => {
    event.preventDefault()
    problem.replaceChildren()
    const value = id => document.getElementById(id).value
    try {
      const { id } = await api('/api/website-tests', { url: value('url'), goal: value('goal'), expected: value('expected'), confirmed: document.getElementById('allowed').checked })
      location.hash = `#/job/${id}`
    } catch (failure) {
      problem.replaceChildren(notice('bad', h('strong', null, 'TESTY cannot start this yet'), h('p', null, failure.message)))
    }
  }
  setPage(root,
    h('div', { class: 'stack' },
      h('h1', null, 'Test a website'),
      h('p', { class: 'lead' }, 'An address alone cannot tell TESTY what "correct" means. So you say what to do, and what should appear when it works. Tirion writes a Playwright test from that, and you read it before anything runs.')),
    h('form', { class: 'panel', id: 'website-form', onsubmit: submit }, ...formFields(data.limits),
      h('div', { class: 'row' }, h('button', { class: 'btn', type: 'submit', id: 'write', disabled: Boolean(data.busy) }, 'Ask Tirion to write the test'), data.busy ? h('span', { class: 'muted' }, 'TESTY is busy with another job.') : null),
      problem),
    h('section', { class: 'stack', 'aria-labelledby': 'rules' }, h('h2', { id: 'rules' }, 'What TESTY does and does not do'), h('ul', { class: 'needs' }, RULES.map(text => h('li', null, text)))))
}

export function websiteView(root) {
  return poll({ load: () => api('/api/overview'), render: (data, error) => draw(root, data, error) })
}
