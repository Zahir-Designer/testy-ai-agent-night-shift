// Test my project: a folder on this computer, a list of its Playwright tests, and one to repeat in an isolated copy.
import { api } from './api.js'
import { boxLine } from './box.js'
import { checkbox, field, h, notice, setScreen } from './dom.js'
import { refreshOverview } from './feed.js'
import { band, guideLink, hero } from './hero.js'
import { whenOverviewLoads } from './overview-screen.js'
import { createScope } from './scope.js'
import { startButton } from './start-button.js'

const RUNS_YOUR_CODE = 'This runs your project\'s own code on this computer, in Chrome, with the permissions of your user account.'

function fileChoice(file, index) {
  const id = `file-${index}`
  const titles = file.tests.length > 3 ? `${file.tests.slice(0, 3).join(', ')} and ${file.tests.length - 3} more` : file.tests.join(', ')
  return h('div', { class: 'check' }, h('input', { type: 'radio', name: 'file', id, value: file.file, required: true }),
    h('label', { for: id }, h('strong', null, file.file), h('br'), h('span', { class: 'muted small' }, `${file.tests.length} ${file.tests.length === 1 ? 'test' : 'tests'}: ${titles}`)))
}

function runForm(scan, limits, onStart, scope) {
  return h('form', { class: 'panel', id: 'run-form', onsubmit: onStart },
    h('h2', null, 'Pick a test file'),
    h('fieldset', null, h('legend', null, 'Test files in this folder'), scan.files.map(fileChoice)),
    field('repetitions', 'How many times to run it', h('input', { type: 'number', id: 'repetitions', min: limits.repeat.min, max: limits.repeat.max, value: limits.repeat.defaultRuns, required: true, 'aria-describedby': 'repetitions-hint' }), `From ${limits.repeat.min} to ${limits.repeat.max}.`),
    checkbox('understand', `I understand: ${RUNS_YOUR_CODE}`),
    h('div', { class: 'row' }, startButton(scope, { label: 'Run this test', id: 'start', submit: true })))
}

function scanResult(scan, limits, onStart, scope) {
  if (!scan.git.ok) return notice('warn', h('strong', null, 'This folder cannot be copied yet'), h('p', null, scan.git.reason))
  if (scan.files.length === 0) return notice('info', h('strong', null, 'No Playwright tests found'), h('p', null, 'TESTY looks for files ending in .spec or .test that import @playwright/test. It found none in this folder.'))
  return runForm(scan, limits, onStart, scope)
}

const riskNotice = () => notice('warn', h('strong', null, 'This runs your code on this computer'), h('p', null, RUNS_YOUR_CODE), h('p', null, 'TESTY never edits your original folder. It works in an isolated Git worktree, a copy of the last commit made outside your project, and removes it when the job ends. Git keeps a short record of that copy inside your project\'s .git folder while it exists. Changes you have not committed are not part of the copy.'))

function scanForm(onScan) {
  return h('form', { class: 'box', id: 'scan-form', onsubmit: onScan },
    boxLine('folder', 'Folder', h('input', { type: 'text', id: 'folder', name: 'folder', required: true, autocomplete: 'off', placeholder: '/Users/you/my-project', 'aria-describedby': 'folder-hint' }), 'The full path, starting with /. It must be a Git project with at least one commit.'),
    h('div', { class: 'end' }, h('span', { class: 'muted' }, 'TESTY never edits your original folder'), h('button', { class: 'btn primary', type: 'submit', id: 'scan' }, 'Find tests')))
}

function showProject(root, data, scope) {
  const result = h('div', { class: 'stack', id: 'result', 'aria-live': 'polite' })
  const resultScope = createScope()
  scope.add(resultScope.clear)
  let folder = ''
  const fail = (title, failure) => result.replaceChildren(notice('bad', h('strong', null, title), h('p', null, failure.message)))
  const start = async event => {
    event.preventDefault()
    const chosen = document.querySelector('input[name="file"]:checked')
    try {
      const { id } = await api('/api/project-tests', { folder, file: chosen?.value, repetitions: Number(document.getElementById('repetitions').value), confirmed: document.getElementById('understand').checked })
      refreshOverview()
      location.hash = `#/job/${id}`
    } catch (failure) {
      fail('TESTY cannot start this yet', failure)
    }
  }
  const scan = async event => {
    event.preventDefault()
    folder = document.getElementById('folder').value
    resultScope.clear()
    result.replaceChildren(h('p', { class: 'muted', role: 'status' }, 'Looking for tests…'))
    try {
      result.replaceChildren(scanResult(await api('/api/projects/scan', { folder }), data.limits, start, resultScope))
    } catch (failure) {
      fail('TESTY could not read that folder', failure)
    }
  }
  setScreen(root,
    hero('Test my project', 'Choose a folder and find out which tests are flaky.', guideLink()),
    band('', scanForm(scan)),
    band('pad', riskNotice(), result))
}

export function projectView(root) {
  return whenOverviewLoads(root, (data, scope) => showProject(root, data, scope))
}
