// Test my project: a folder on this computer, a list of its Playwright tests, and one to repeat in an isolated copy.
import { api } from './api.js'
import { checkbox, field, h, notice, setPage, showLoadError } from './dom.js'
import { poll } from './poll.js'

const RUNS_YOUR_CODE = 'This runs your project\'s own code on this computer, in Chrome, with the permissions of your user account.'

function fileChoice(file, index) {
  const id = `file-${index}`
  const titles = file.tests.length > 3 ? `${file.tests.slice(0, 3).join(', ')} and ${file.tests.length - 3} more` : file.tests.join(', ')
  return h('div', { class: 'check' }, h('input', { type: 'radio', name: 'file', id, value: file.file, required: true }),
    h('label', { for: id }, h('strong', null, file.file), h('br'), h('span', { class: 'muted small' }, `${file.tests.length} ${file.tests.length === 1 ? 'test' : 'tests'}: ${titles}`)))
}

function runForm(scan, limits, onStart) {
  return h('form', { class: 'panel', id: 'run-form', onsubmit: onStart },
    h('h2', null, 'Pick a test file'),
    h('fieldset', null, h('legend', null, 'Test files in this folder'), scan.files.map(fileChoice)),
    field('repetitions', 'How many times to run it', h('input', { type: 'number', id: 'repetitions', min: limits.repeat.min, max: limits.repeat.max, value: limits.repeat.defaultRuns, required: true, 'aria-describedby': 'repetitions-hint' }), `From ${limits.repeat.min} to ${limits.repeat.max}.`),
    checkbox('understand', `I understand: ${RUNS_YOUR_CODE}`),
    h('div', { class: 'row' }, h('button', { class: 'btn', type: 'submit', id: 'start' }, 'Run this test')))
}

function scanResult(scan, limits, onStart) {
  if (!scan.git.ok) return notice('warn', h('strong', null, 'This folder cannot be copied yet'), h('p', null, scan.git.reason))
  if (scan.files.length === 0) return notice('info', h('strong', null, 'No Playwright tests found'), h('p', null, 'TESTY looks for files ending in .spec or .test that import @playwright/test. It found none in this folder.'))
  return runForm(scan, limits, onStart)
}

function draw(root, data, error) {
  if (error) return showLoadError(root, error)
  const result = h('div', { class: 'stack', id: 'result', 'aria-live': 'polite' })
  let folder = ''
  const fail = (title, failure) => result.replaceChildren(notice('bad', h('strong', null, title), h('p', null, failure.message)))
  const start = async event => {
    event.preventDefault()
    const chosen = document.querySelector('input[name="file"]:checked')
    try {
      const { id } = await api('/api/project-tests', { folder, file: chosen?.value, repetitions: Number(document.getElementById('repetitions').value), confirmed: document.getElementById('understand').checked })
      location.hash = `#/job/${id}`
    } catch (failure) {
      fail('TESTY cannot start this yet', failure)
    }
  }
  const scan = async event => {
    event.preventDefault()
    folder = document.getElementById('folder').value
    result.replaceChildren(h('p', { class: 'muted', role: 'status' }, 'Looking for tests…'))
    try {
      result.replaceChildren(scanResult(await api('/api/projects/scan', { folder }), data.limits, start))
    } catch (failure) {
      fail('TESTY could not read that folder', failure)
    }
  }
  setPage(root,
    h('div', { class: 'stack' },
      h('h1', null, 'Test my project'),
      h('p', { class: 'lead' }, 'Point TESTY at a local folder that holds Playwright tests. It lists them, you pick one, and TESTY runs it several times to see how steady it is.')),
    notice('warn', h('strong', null, 'This runs your code on this computer'), h('p', null, RUNS_YOUR_CODE), h('p', null, 'TESTY never edits your original folder. It works in an isolated Git worktree, a copy of the last commit made outside your project, and removes it when the job ends. Git keeps a short record of that copy inside your project\'s .git folder while it exists. Changes you have not committed are not part of the copy.')),
    h('form', { class: 'panel', id: 'scan-form', onsubmit: scan },
      field('folder', 'Project folder', h('input', { type: 'text', id: 'folder', name: 'folder', required: true, autocomplete: 'off', placeholder: '/Users/you/my-project', 'aria-describedby': 'folder-hint' }), 'The full path, starting with /. It must be a Git project with at least one commit.'),
      h('div', { class: 'row' }, h('button', { class: 'btn secondary', type: 'submit', id: 'scan' }, 'List the tests'))),
    result)
}

export function projectView(root) {
  return poll({ load: () => api('/api/overview'), render: (data, error) => draw(root, data, error) })
}
