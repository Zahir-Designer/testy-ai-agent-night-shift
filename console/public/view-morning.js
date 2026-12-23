// The morning report. First the design's short view: the summary, the counts, and for each problem the bars before and
// after, the proof and the person's answer. Everything the report knows is under "Show the details". It opens at
// `#/report` (the newest shift) and at `#/shift/<id>/report`.
import { api } from './api.js'
import { h, notice, setPage, setScreen, showLoadError } from './dom.js'
import { band, hero, stats } from './hero.js'
import { countsOf } from './problem-look.js'
import { poll } from './poll.js'
import { detailsSection } from './report-details.js'
import { findingCard } from './report-findings.js'
import { startingWords } from './view-live.js'
import { shareReportButton } from './share-report.js'
import { startedLine } from './shift-name.js'
import { starLine, starLineWanted } from './star-line.js'

function countStats(problems) {
  const { repaired, appBugs, merged } = countsOf(problems)
  return stats([
    { label: 'Repaired and proved', value: String(repaired), note: repaired > 0 ? 'waiting for your review' : 'none yet', tone: repaired > 0 ? 'good' : '' },
    { label: 'App bugs', value: String(appBugs), note: appBugs > 0 ? 'needs a developer' : 'none found', tone: appBugs > 0 ? 'bad' : '' },
    { label: 'Merged', value: String(merged), note: 'only you can merge' }
  ])
}

function draw(root, report, error, share) {
  if (error) return showLoadError(root, error)
  if (report.starting) return setPage(root, h('div', { class: 'stack' }, ...startingWords()))
  // A page drawn again keeps the details open if the person had opened them.
  const detailsWereOpen = document.getElementById('details')?.open === true
  const shift = { id: report.id, answers: report.answers, onSaved: answers => { report.answers = answers } }
  const subtitle = report.summary.length > 0 ? report.summary.join(' ') : report.greeting
  setScreen(root,
    hero(report.title, [subtitle, startedLine(report)], share),
    countStats(report.problems),
    band('pad',
      report.hasReport ? null : notice('info', h('strong', null, 'No report has been written yet'), h('p', null, 'The report is written after each finished round. This page updates by itself.')),
      report.problems.map(problem => findingCard(problem, shift)),
      detailsSection(report, detailsWereOpen),
      starLineWanted({ finished: report.status === 'finished', hasResult: report.hasReport }) ? starLine() : null))
}

export function morningView(root, [id]) {
  let latest = null
  return poll({
    load: async () => {
      const { live, morning, starting } = await api(`/api/shifts/${id}`)
      if (starting) return { starting: true, running: true }
      return { ...morning, running: live.status === 'running', status: live.status }
    },
    render: (data, error) => {
      latest = data ?? latest
      draw(root, data, error, shareReportButton(() => latest))
    },
    keepGoing: report => report?.running === true,
    intervalMs: 5000
  })
}
