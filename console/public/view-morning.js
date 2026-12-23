// The morning report: what needs you first, then each problem with its counts, cause, code, proof and pull request.
import { api } from './api.js'
import { codeBlock, h, notice, pill, setPage, showLoadError, table } from './dom.js'
import { CAUSE_TEXT, LABEL_TEXT, dateTime, duration, percent, plainText, plural, reviewLink, sentenceCase } from './format.js'
import { poll } from './poll.js'

const VERDICT = { verified: ['Verified', 'good'], rejected: ['Rejected', 'bad'], 'not-verified': ['Not verified yet', 'warn'] }
const SETUP = { alone: 'Alone', together: 'Together' }

// A link inside the page must not change the address, because the address picks the screen.
const jumpTo = id => event => {
  event.preventDefault()
  const target = document.getElementById(id)
  target?.scrollIntoView({ block: 'start' })
  target?.setAttribute('tabindex', '-1')
  target?.focus()
}

// What a test needs from the person, as a sentence. A request to review a patch file becomes a link to the code change.
function needSentence(problem) {
  const text = plainText(problem.need)
  const review = reviewLink(text)
  if (!review) return sentenceCase(text)
  return [h('a', { href: '#', onclick: jumpTo(`code-${problem.id}`) }, review.link), review.rest]
}

function needsList(report) {
  const needing = report.problems.filter(problem => problem.need)
  if (report.generalNeeds.length + needing.length === 0) return h('p', null, report.roundsFinished === 0 ? 'Nothing yet: no round has finished.' : 'Nothing needs you right now.')
  return h('ol', { class: 'needs' },
    report.generalNeeds.map(text => h('li', null, sentenceCase(plainText(text)))),
    needing.map(problem => h('li', null, h('a', { href: '#', onclick: jumpTo(`problem-${problem.file}`) }, problem.file), ': ', needSentence(problem))))
}

function countsTable(problem) {
  const rows = problem.counts.map(row => [SETUP[row.setup] ?? row.setup, row.test, `${row.passed} of ${plural(row.attempts, 'run')}`, percent(row.passPercent), LABEL_TEXT[row.label] ?? row.label])
  return table(['Setup', 'Test', 'Passed', 'Pass rate', 'How often it fails'], rows)
}

function exampleLine(example) {
  const order = example.actions.map(action => `${action.action} on claim #${action.claimId} (${action.before} to ${action.after})`).join(', then ')
  return `In a failing run (${example.setup}, seed ${example.seed}) the app recorded ${order || 'no decision'}. Claim IDs seen: ${example.claimIds.map(id => `#${id}`).join(', ')}.`
}

function whatHappened(problem) {
  const where = problem.lines.length > 0 ? `sample/${problem.file}, line ${problem.lines.join(', ')}` : `sample/${problem.file} (no failing line was recorded)`
  return h('section', { 'aria-labelledby': `what-${problem.id}` }, h('h4', { id: `what-${problem.id}` }, 'What happened'),
    h('p', null, `Where: ${where}.`),
    h('p', null, `When: started ${dateTime(problem.startedAt)}, finished ${dateTime(problem.finishedAt)}; round ${problem.rounds.join(', ')}. Browser: ${problem.browser ?? 'not recorded'}.`),
    countsTable(problem),
    problem.example ? h('p', null, exampleLine(problem.example)) : null)
}

function why(problem) {
  return h('section', { 'aria-labelledby': `why-${problem.id}` }, h('h4', { id: `why-${problem.id}` }, 'Why'), h('p', null, problem.plain), h('p', { class: 'muted' }, `Evidence: ${plainText(problem.reason)}`))
}

function codeChange(problem) {
  const { patch } = problem
  if (!patch) return h('section', null, h('h4', null, 'The change'), h('p', null, 'TESTY changed nothing for this test.'))
  return h('section', { 'aria-labelledby': `code-${problem.id}` }, h('h4', { id: `code-${problem.id}` }, 'The change'),
    h('p', null, `Tirion changed only ${patch.file}: ${plural(patch.added, 'line')} added, ${patch.removed} removed.`),
    h('div', { class: 'compare' },
      h('div', null, h('p', { class: 'muted' }, 'Before'), codeBlock(patch.before, `${problem.file} before the change`)),
      h('div', null, h('p', { class: 'muted' }, 'After'), codeBlock(patch.after, `${problem.file} after the change`))))
}

function cleanRunText(label, chance) {
  if (!chance || chance.runs === 0) return `${label}: not measured.`
  return `${label}: every test passed in ${chance.clean} of ${plural(chance.runs, 'run')} (${percent(chance.percent)}).`
}

function proof(problem) {
  const { patch } = problem
  const [verdict, kind] = patch ? VERDICT[patch.verdict] ?? [patch.verdict, ''] : ['No repair to prove', '']
  return h('section', { 'aria-labelledby': `proof-${problem.id}` }, h('h4', { id: `proof-${problem.id}` }, 'Proof'),
    h('div', { class: 'row' }, pill(verdict, kind)),
    patch?.reasons.length ? notice('bad', h('strong', null, 'Why it was rejected'), h('p', null, patch.reasons.join(' '))) : null,
    patch?.fixedRuns ? h('p', null, `The repaired test passed ${patch.fixedRuns.passed} of ${plural(patch.fixedRuns.total, 'repeated run')}.`) : null,
    patch?.brokenAppCaught ? h('p', null, `A broken app was still caught in ${patch.brokenAppCaught.caught} of ${plural(patch.brokenAppCaught.total, 'run')}.`) : (patch ? h('p', null, 'The broken-app check has not finished.') : null),
    h('p', null, cleanRunText('Clean run chance before', problem.cleanRunChance.before)),
    h('p', null, cleanRunText('Clean run chance after', problem.cleanRunChance.after ?? { runs: 0 })))
}

function sonar(problem) {
  const { sonar: result } = problem
  const source = result.source === 'main' ? 'for the main branch (no pull request exists for this repair)' : 'for the pushed commit'
  return h('section', null, h('h4', null, 'SonarQube'), h('p', null, `Result ${source}: ${result.status}. ${plainText(result.reason)}${result.openIssues ? ` Open issues: ${result.openIssues}.` : ''}`))
}

function pullRequest(problem) {
  const pr = problem.pullRequest
  const text = pr ? `Branch ${pr.branch}${pr.pushed ? ' was pushed' : ' was not pushed'}. ${pr.number ? `Draft pull request #${pr.number} (${(pr.state ?? '').toLowerCase()}).` : 'No pull request was opened.'}` : 'No branch was pushed and no pull request was opened.'
  return h('section', null, h('h4', null, 'Pull request'), h('p', null, text), pr?.url ? h('p', null, h('a', { href: pr.url, rel: 'noreferrer noopener' }, `Open pull request #${pr.number}`)) : null)
}

function problemCard(problem) {
  if (!problem.measured) return h('article', { class: 'problem', id: `problem-${problem.file}` }, h('h3', null, problem.file), h('p', null, 'Not measured yet.'))
  return h('article', { class: 'problem', id: `problem-${problem.file}`, 'aria-labelledby': `title-${problem.id}` },
    h('div', { class: 'row-between' }, h('h3', { id: `title-${problem.id}` }, problem.file), pill(CAUSE_TEXT[problem.cause] ?? problem.cause, problem.cause === 'app-bug' ? 'bad' : '')),
    whatHappened(problem), why(problem), codeChange(problem), proof(problem), sonar(problem), pullRequest(problem))
}

function troubleSection(report) {
  const { time } = report
  return h('section', { class: 'stack', 'aria-labelledby': 'trouble' }, h('h2', { id: 'trouble' }, 'What went wrong'),
    report.wentWrong.length === 0 ? h('p', null, 'Nothing failed so far.') : h('ul', { class: 'needs' }, report.wentWrong.map(text => h('li', null, plainText(text)))),
    h('p', { class: 'muted' }, `Unattended work: ${duration(time.workingMs)} in ${plural(time.sessions, 'session')}. Downtime, not counted as work: ${duration(time.downtimeMs)} across ${plural(time.interruptions, 'interruption')}.`))
}

function draw(root, report, error) {
  if (error) return showLoadError(root, error)
  setPage(root,
    h('div', { class: 'stack' },
      h('h1', null, 'Morning report'),
      h('p', { class: 'lead', id: 'greeting' }, report.greeting),
      h('p', { id: 'summary' }, report.summary.join(' ')),
      h('h2', { id: 'needs' }, 'What needs you'),
      needsList(report)),
    report.hasReport ? null : notice('info', h('strong', null, 'No report has been written yet'), h('p', null, 'The report is written after each finished round. This page updates by itself.')),
    notice('info', h('strong', null, 'The faults are on purpose'), h('p', null, report.sampleNote)),
    h('section', { class: 'stack-lg', 'aria-labelledby': 'tests' }, h('h2', { id: 'tests' }, 'What each test did'), report.problems.map(problemCard)),
    troubleSection(report),
    h('section', { class: 'stack', 'aria-labelledby': 'pr' }, h('h2', { id: 'pr' }, 'Pull requests and quality gate'), [...report.publishing, ...report.gate].map(line => h('p', null, plainText(line)))),
    h('p', null, h('a', { href: `#/shift/${report.id}` }, 'Back to the live shift')))
}

export function morningView(root, [id]) {
  return poll({
    load: async () => {
      const { live, morning } = await api(`/api/shifts/${id}`)
      return { ...morning, running: live.status === 'running' }
    },
    render: (data, error) => draw(root, data, error),
    keepGoing: report => report?.running === true,
    intervalMs: 5000
  })
}
