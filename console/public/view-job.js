// One website or project test: Tirion writing it, the person reading it, the repeated runs, and the plain verdict.
import { api } from './api.js'
import { checkbox, codeBlock, field, h, notice, setPage, showLoadError, table } from './dom.js'
import { JOB_STATUS, LABEL_TEXT, dateTime, percent, plural } from './format.js'
import { poll } from './poll.js'
import { createScope } from './scope.js'
import { starLine, starLineWanted } from './star-line.js'
import { startButton } from './start-button.js'
import { pill } from './state.js'

const WORKING = ['writing', 'running']
const RUN_RESULT = { passed: ['Passed', 'good'], failed: ['Failed', 'bad'], error: ['Could not run', 'warn'] }

function failureOf(run) {
  const failed = (run.tests ?? []).find(test => test.status !== 'passed')
  if (run.status === 'error') return run.error
  return failed ? `"${failed.test}"${failed.line ? `, line ${failed.line}` : ''}: ${failed.error || failed.status}` : ''
}

function runsTable(job) {
  if (job.runs.length === 0) return h('p', { class: 'muted' }, 'No run has finished yet.')
  const rows = job.runs.map(run => [`Run ${run.n}`, pill(...RUN_RESULT[run.status] ?? [run.status, '']), dateTime(run.startedAt), failureOf(run) || 'Every test passed.'])
  return table(['Run', 'Result', 'Started', 'What happened'], rows)
}

function summaryTable(summary) {
  const rows = summary.tests.map(row => [row.test, `${row.passed} of ${row.attempts}`, percent(row.passPercent), LABEL_TEXT[row.label] ?? row.label])
  return table(['Test', 'Passed', 'Pass rate', 'How often it fails'], rows)
}

function summarySection(job) {
  const { summary } = job
  const chance = summary.cleanRunChance
  return h('section', { class: 'panel', 'aria-labelledby': 'verdict' },
    h('h2', { id: 'verdict' }, summary.title),
    h('p', null, summary.sentence),
    summary.errors > 0 ? notice('warn', h('strong', null, `${plural(summary.errors, 'run')} could not finish`), h('p', null, 'A run that could not start, for example because Chrome was missing, is not counted as a pass or a failure.')) : null,
    summary.tests.length > 0 ? summaryTable(summary) : null,
    h('p', null, `Clean run chance: every test passed in ${chance.clean} of ${plural(chance.runs, 'finished run')} (${percent(chance.percent)}).`),
    h('p', { class: 'muted small' }, 'This describes only these runs. It does not promise how the test will behave tomorrow.'))
}

function reviewForm(job, limits, onRun, scope) {
  return h('form', { class: 'panel', id: 'run-form', onsubmit: onRun },
    h('h2', null, 'Run it'),
    h('p', null, 'TESTY repeats this test and reports whether it passes steadily, fails steadily, or is flaky.'),
    field('repetitions', 'How many times to run it', h('input', { type: 'number', id: 'repetitions', min: limits.min, max: limits.max, value: limits.defaultRuns, required: true, 'aria-describedby': 'repetitions-hint' }), `From ${limits.min} to ${limits.max}, with a ${limits.gapMs / 1000} second pause between runs.`),
    checkbox('allowed', `I am allowed to test ${job.target.origin}.`),
    h('div', { class: 'row' }, startButton(scope, { label: 'Run the test', id: 'run', submit: true })))
}

// The person's expected result beside what the test checks. TESTY proved only that each line is in the person's own
// words, not that the lines add up to everything expected, so the person is asked and told so plainly.
function coverageSection(job) {
  return h('section', { class: 'panel', 'aria-labelledby': 'coverage-title' },
    h('h2', { id: 'coverage-title' }, 'Does this cover everything you expect?'),
    h('div', { class: 'compare' },
      h('div', null, h('h3', null, 'What you said should appear'), h('p', null, job.expected)),
      h('div', null, h('h3', null, 'What the test checks'), h('ul', { class: 'needs', id: 'checks' }, job.checks.map(words => h('li', null, words))))),
    notice('warn', h('strong', null, 'TESTY cannot judge this by itself'), h('p', null, 'It only made sure that each line on the right is in your own words and has a check in the test. It cannot tell whether those lines add up to everything you expect. Compare the two sides yourself. If something you expect is missing, do not run the test.')))
}

function describeTarget(job) {
  if (job.kind === 'website') return [h('p', null, h('strong', null, 'Site: '), job.target.url), h('p', null, h('strong', null, 'What to do: '), job.goal), h('p', null, h('strong', null, 'What should appear: '), job.expected)]
  return [h('p', null, h('strong', null, 'Folder: '), job.folder), h('p', null, h('strong', null, 'Test file: '), job.file), h('p', { class: 'muted' }, 'TESTY ran an isolated Git worktree copy of the last commit. Your folder was not edited.')]
}

function stateNotice(job) {
  if (job.status === 'writing') return notice('info', h('strong', null, 'Tirion is writing the test'), h('p', null, 'This can take a few minutes. You can leave this page open. Nothing runs until you have read the test and clicked Run.'))
  if (job.status === 'running') return notice('info', h('strong', null, `Run ${job.runs.length} of ${job.repetitions} finished`), h('p', null, 'The page updates by itself.'))
  if (['error', 'stopped', 'interrupted'].includes(job.status)) return notice(job.status === 'error' ? 'bad' : 'warn', h('strong', null, JOB_STATUS[job.status][0]), h('p', null, job.error))
  return null
}

function draw(root, data, error, onRun, stop, scope) {
  if (error) return showLoadError(root, error)
  const { job, limits, busy } = data
  const [statusText, kind] = JOB_STATUS[job.status] ?? [job.status, '']
  setPage(root,
    h('div', { class: 'stack' }, h('div', { class: 'row-between' }, h('h1', null, job.kind === 'website' ? 'Website test' : 'Project test'), pill(statusText, kind)), ...describeTarget(job)),
    stateNotice(job),
    WORKING.includes(job.status) && busy?.id === job.id ? h('div', null, h('button', { class: 'btn danger', type: 'button', id: 'stop', onclick: stop }, 'Stop this job')) : null,
    job.kind === 'website' && job.test && job.checks ? coverageSection(job) : null,
    job.test ? h('section', { class: 'stack', 'aria-labelledby': 'test-title' }, h('h2', { id: 'test-title' }, 'The test Tirion wrote'),
      job.status === 'review' ? notice('warn', h('strong', null, 'Read it before you run it'), h('p', null, 'This is code, and it will run on this computer. TESTY refused any test that opens another site, loads other code or hides errors, but you are the final check.')) : null,
      codeBlock(job.test.split('\n'), 'Playwright test written by Tirion')) : null,
    job.status === 'review' ? reviewForm(job, limits.repeat, onRun, scope) : null,
    job.summary ? summarySection(job) : null,
    job.runs.length > 0 ? h('section', { class: 'stack', 'aria-labelledby': 'runs-title' }, h('h2', { id: 'runs-title' }, 'Every run'), runsTable(job)) : null,
    h('p', null, h('a', { href: '#/' }, 'Back to the overview')),
    starLineWanted({ finished: job.status === 'done', hasResult: Boolean(job.summary) }) ? starLine() : null)
}

async function load(id) {
  const [job, overview] = await Promise.all([api(`/api/jobs/${id}`), api('/api/overview')])
  return { job, limits: overview.limits, busy: overview.busy }
}

export function jobView(root, [id]) {
  const run = async event => {
    event.preventDefault()
    try {
      await api(`/api/website-tests/${id}/run`, { repetitions: Number(document.getElementById('repetitions').value), confirmed: document.getElementById('allowed').checked })
      location.reload()
    } catch (failure) {
      document.getElementById('run-form').append(notice('bad', h('strong', null, 'TESTY cannot run it yet'), h('p', null, failure.message)))
    }
  }
  const stop = () => api('/api/stop', {}).catch(failure => document.getElementById('stop').after(notice('bad', h('p', null, failure.message))))
  const scope = createScope()
  const stopPolling = poll({
    load: () => load(id),
    render: (data, error) => {
      scope.clear()
      draw(root, data, error, run, stop, scope)
    },
    keepGoing: data => WORKING.includes(data?.job.status)
  })
  return () => {
    stopPolling()
    scope.clear()
  }
}
