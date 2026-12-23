// Sharing the history: what the filters show right now, as a short summary, one HTML file, a spreadsheet, or a print
// (the print style hides everything but the list). `getShown` gives the rows and how many there are in all.
import { h } from './dom.js'
import { icon } from './icons.js'
import { copyText, saveFile } from './send-out.js'
import { openShare } from './share-dialog.js'
import { historyCsv, historyPage, historySummary } from './share-text.js'

export function shareHistory(getShown) {
  const options = () => ({ total: getShown().total })
  openShare({
    title: 'Share your history',
    intro: 'What is shown now. Anyone can open it. They do not need TESTY.',
    ways: [
      { name: 'Copy a short summary', text: 'Paste it into Slack, Teams, WhatsApp or an email.', icon: 'chat-text', end: 'copy', run: () => copyText(historySummary(getShown().rows, options()), 'Summary copied. Paste it in a chat or an email.') },
      { name: 'Save as a file', text: 'One page to attach to an email. It opens in any browser.', icon: 'file-text', end: 'download-simple', run: () => saveFile(historyPage(getShown().rows, options()), 'text/html', 'testy-history.html') },
      { name: 'Save as PDF or print', text: 'Good for a meeting, or to keep a record.', icon: 'printer', end: 'arrow-up-right', run: () => window.print() },
      { name: 'Save as a spreadsheet', text: 'Opens in Excel, Numbers or Google Sheets.', icon: 'table', end: 'download-simple', run: () => saveFile(historyCsv(getShown().rows), 'text/csv', 'testy-history.csv') }
    ]
  })
}

export const shareHistoryButton = getShown => h('button', { class: 'btn', type: 'button', id: 'share', onclick: () => shareHistory(getShown) }, icon('export'), 'Share history')
