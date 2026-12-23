// Part 2 of the page, "What TESTY found": one article for each test that failed.
import { plural } from './public/format.js'
import { repairTimes } from './report-log.mjs'
import { escapeHtml } from './report-safe.mjs'
import { beforeOf, chartNotes, proofOf, stripsOf } from './report-strips.mjs'
import { MISSING, count, isNumber, prLink, seconds, sonarSentence, svgIcon } from './report-text.mjs'
import { answerWords, quoteLeadingTest } from './report-words.mjs'

const LEGEND = '<div class="key"><span><svg viewBox="0 0 5 18" aria-hidden="true"><rect class="f" width="5" height="18" rx="1"/></svg>A run that failed</span><span><svg viewBox="0 0 5 18" aria-hidden="true"><rect class="p" y="12" width="5" height="6" rx="1"/></svg>A run that passed</span><span>Each bar is one real run, in order.</span></div>'

function statusOf(problem, flags, icons) {
  const patch = problem.patch
  if (flags.bug) return { word: 'App bug', tone: 'bad', icon: icons['bug-bold'] }
  if (flags.repaired) return { word: 'Repaired and proved', tone: 'good', icon: icons['check-bold'] }
  if (patch?.verdict === 'rejected') return { word: 'Repair turned down', tone: 'bad', icon: icons['x-bold'] }
  if (patch) return { word: 'Repair not proved yet', tone: 'warn', icon: icons.question }
  const word = problem.cause === 'inconclusive' ? 'Not sure yet' : 'Found, not repaired yet'
  return { word, tone: 'warn', icon: icons.question }
}

const statusLine = state => `<p class="status"><span class="badge ${state.tone}">${svgIcon(state.icon)}</span><strong class="${state.tone}">${state.word}</strong></p>`

// When the sentence starts with the name of a measured test, the name is in quotation marks.
function whyText({ clean }, { problem, entry }) {
  const text = clean(problem.reason || problem.plain || entry.lead)
  const tests = (problem.counts ?? []).map(row => clean(row.test))
  return escapeHtml(quoteLeadingTest(text, tests))
}

function sureText(counts, rounds) {
  if (!counts) return MISSING
  const failed = counts.total - counts.passed
  const scope = failed === counts.total ? `every run (${counts.total} of ${counts.total})` : `${failed} of ${counts.total} runs`
  const seen = rounds > 0 ? `, seen over ${plural(rounds, 'round')}` : ''
  return `It failed in ${scope}${seen}.`
}

function editedText(patch) {
  if (isNumber(patch.added) && isNumber(patch.removed)) return ` ${plural(patch.added, 'line')} added, ${patch.removed} removed in ${patch.file}.`
  return ` The change is in ${patch.file}.`
}

function changedText(problem, entry) {
  if (!problem.patch) return entry.unchanged ?? 'Nothing yet. TESTY has not changed this test.'
  return `${entry.changed ?? 'The test file was edited.'}${editedText(problem.patch)}`
}

function caughtText(caught) {
  if (!caught || !isNumber(caught.total)) return ''
  return ` Then TESTY broke the app on purpose ${plural(caught.total, 'time')}, and the test caught it ${plural(caught.caught, 'time')}.`
}

function proofText({ problem, flags }, proof) {
  const patch = problem.patch
  const reasons = flags.repaired ? '' : ` ${(patch.reasons ?? []).join(' ')}`
  if (!proof) return `${MISSING}.${reasons}`
  return `The repaired test passed ${count(proof.passed)} of ${count(proof.total)} runs.${caughtText(patch.brokenAppCaught)}${reasons}`
}

function patchRows({ c, entries }, item, proof) {
  const spent = repairTimes(entries, item.problem.patch.id)
  return [
    ['Time to repair', `Tirion wrote it in ${c(seconds(spent.tirionMs))}. TESTY proved it in ${c(seconds(spent.proofMs))}.`],
    ['Proof', c(proofText(item, proof).trim())]
  ]
}

function readPullRequest(c, problem) {
  const link = prLink(c, problem, 'pull request')
  return link ? `Read ${link}.` : 'Read the code change in part 5 and apply it yourself if you agree.'
}

function nextText(c, { problem, flags, entry }) {
  if (flags.repaired) return `${c(sonarSentence(problem))} ${readPullRequest(c, problem)}`
  if (problem.patch?.verdict === 'rejected') return 'Nothing to merge: TESTY turned the repair down.'
  return c(entry.next)
}

function rowsOf(facts, item, before, proof) {
  const { c } = facts
  const { problem, entry } = item
  const rows = [
    ['Test', c(problem.file)],
    ['Why it failed', whyText(facts, item)],
    ['How sure', c(sureText(before.counts, problem.rounds?.length ?? 0))],
    ['What changed', c(changedText(problem, entry))]
  ]
  if (problem.patch) rows.push(...patchRows(facts, item, proof))
  rows.push(['What next', nextText(c, item)])
  return rows
}

const rowHtml = ([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`

function saysHtml({ includeAnswers, answers }, problem) {
  const says = includeAnswers ? answerWords(answers?.[problem.id]) : null
  return says ? `<p class="says"><b>Reviewer says:</b> ${escapeHtml(says)}</p>` : ''
}

function findingHtml(facts, item) {
  const { c, entries, assets } = facts
  const { problem, flags, entry } = item
  const before = beforeOf(entries, problem)
  const proof = proofOf(problem.patch)
  const strips = stripsOf(before, proof, Boolean(problem.patch))
  const rows = rowsOf(facts, item, before, proof).map(rowHtml).join('')
  const head = `<h3>${c(entry.title)}</h3><p class="lead">${c(entry.lead || problem.plain)}</p>`
  return `<article class="find">${statusLine(statusOf(problem, flags, assets.icons))}${head}${strips.html}${chartNotes(c, strips.size, proof)}<dl>${rows}</dl>${saysHtml(facts, problem)}</article>`
}

export function foundHtml(facts) {
  if (facts.failedOnes.length > 0) return `${LEGEND}${facts.failedOnes.map(item => findingHtml(facts, item)).join('')}`
  const words = facts.tally.measured === 0 ? 'No test has been measured yet.' : 'TESTY found nothing wrong with the tests it checked.'
  return `<p class="empty">${words}</p>`
}
