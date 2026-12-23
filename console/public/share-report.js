// Sharing the morning report: the designed page TESTY builds (opened, saved or printed), or a short summary to paste.
// `getReport` gives the report as it is now, so answers given a moment ago are included.
import { h } from './dom.js'
import { icon } from './icons.js'
import { copyText, openPage, printPage, saveFile } from './send-out.js'
import { openShare } from './share-dialog.js'
import { reportSummary } from './share-text.js'

const addressOf = (id, withAnswers) => `/api/shifts/${encodeURIComponent(id)}/report.html${withAnswers ? '?answers=1' : ''}`

async function saveReport(id, withAnswers) {
  const response = await fetch(addressOf(id, withAnswers))
  if (!response.ok) throw new Error('TESTY could not build the report page.')
  saveFile(await response.text(), 'text/html', 'testy-morning-report.html')
}

export function shareReport(getReport) {
  const { id } = getReport()
  openShare({
    title: 'Share this report',
    intro: 'Anyone can open it. They do not need TESTY.',
    answers: true,
    ways: [
      { name: 'Open the report', text: 'See exactly what other people will get.', icon: 'file-text', end: 'arrow-up-right', run: ({ withAnswers }) => openPage(addressOf(id, withAnswers)) },
      { name: 'Copy a short summary', text: 'Paste it into Slack, Teams, WhatsApp or an email.', icon: 'chat-text', end: 'copy', run: ({ withAnswers }) => copyText(reportSummary(getReport(), { withAnswers }), 'Summary copied. Paste it in a chat or an email.') },
      { name: 'Save as a file', text: 'One page to attach to an email. It opens in any browser.', icon: 'file-text', end: 'download-simple', run: ({ withAnswers }) => saveReport(id, withAnswers) },
      { name: 'Save as PDF or print', text: 'Good for a meeting, or to keep a record.', icon: 'printer', end: 'arrow-up-right', run: ({ withAnswers }) => printPage(addressOf(id, withAnswers)) }
    ]
  })
}

export const shareReportButton = getReport => h('button', { class: 'btn', type: 'button', id: 'share', onclick: () => shareReport(getReport) }, icon('export'), 'Share report')
