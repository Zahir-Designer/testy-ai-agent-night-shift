// The first screen: what TESTY does, three ways to begin, and what has already run.
import { api } from './api.js'
import { h, pill, setPage, showLoadError } from './dom.js'
import { JOB_STATUS, SHIFT_STATUS, dateTime } from './format.js'
import { poll } from './poll.js'

const CHOICES = [
  { href: '#/sample', title: 'Try the sample app', text: 'Watch TESTY work on a small expense app. Its tests contain faults that were placed there on purpose.' },
  { href: '#/website', title: 'Test a website', text: 'Say what to do on a page and what should appear. Tirion writes the test, and TESTY repeats it to see how steady it is.' },
  { href: '#/project', title: 'Test my project', text: 'Pick a Playwright test in a folder on this computer and see how often it passes.' }
]

const STORY = [
  'A test sometimes fails.',
  'TESTY finds out why.',
  'TESTY has Tirion repair the test on a separate branch.',
  'TESTY proves the repair, and opens a draft pull request.',
  'You review it in the morning and decide whether to merge.'
]

function choice({ href, title, text }) {
  return h('a', { class: 'choice', href }, h('h2', null, title), h('p', null, text))
}

function shiftRow(shift) {
  const [text, kind] = SHIFT_STATUS[shift.status] ?? [shift.status, '']
  return h('li', null,
    h('span', null, h('strong', null, `Shift ${shift.id}`), ` · started ${dateTime(shift.createdAt)}`),
    h('span', { class: 'row' }, pill(text, kind), h('a', { href: `#/shift/${shift.id}` }, 'Live shift'), h('a', { href: `#/shift/${shift.id}/report` }, 'Morning report')))
}

function jobRow(job) {
  const [text, kind] = JOB_STATUS[job.status] ?? [job.status, '']
  return h('li', null,
    h('span', null, h('strong', null, job.title), ` · ${dateTime(job.createdAt)}`),
    h('span', { class: 'row' }, pill(job.verdict ?? text, job.verdict ? '' : kind), h('a', { href: `#/job/${job.id}` }, 'Open')))
}

function recentWork(data) {
  const rows = [...data.shifts.map(shiftRow), ...data.jobs.map(jobRow)]
  return h('section', { class: 'stack', 'aria-labelledby': 'recent' },
    h('h2', { id: 'recent' }, 'Work already on this computer'),
    rows.length === 0 ? h('p', { class: 'muted' }, 'Nothing has run yet. Pick one of the three choices above.') : h('ul', { class: 'list' }, rows))
}

function draw(root, data, error) {
  if (error) return showLoadError(root, error)
  setPage(root,
    h('div', { class: 'stack' },
      h('h1', null, 'TESTY repairs flaky browser tests overnight, and proves each repair works.'),
      h('p', { class: 'lead' }, 'A flaky test passes on one run and fails on another, although nobody changed the app. TESTY finds out why and has Tirion repair the test. It then breaks the app on purpose to check the repaired test still catches the break.')),
    h('section', { class: 'stack', 'aria-labelledby': 'choose' }, h('h2', { id: 'choose' }, 'How do you want to begin?'), h('div', { class: 'choices' }, CHOICES.map(choice))),
    data.busy ? h('p', { class: 'muted' }, 'TESTY is busy right now. You can still read earlier work below.') : null,
    h('section', { class: 'stack', 'aria-labelledby': 'story' }, h('h2', { id: 'story' }, 'What happens'), h('ol', { class: 'needs' }, STORY.map(step => h('li', null, step)))),
    recentWork(data))
}

export function startView(root) {
  return poll({ load: () => api('/api/overview'), render: (data, error) => draw(root, data, error), keepGoing: data => Boolean(data?.busy) })
}
