// The ways a person takes something out of TESTY: copy words, save a file, open or print a page in a new tab. Each one
// happens only on a click and sends nothing anywhere; the browser does the saving and the printing.
import { say } from './toast.js'

export function copyText(text, done = 'Copied') {
  navigator.clipboard.writeText(text).then(
    () => say(done),
    () => say('Could not copy. Select the text instead.')
  )
}

// The file goes to the person's own downloads through the browser.
export function saveFile(text, type, name) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type }))
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
  say(`${name} was saved by your browser.`)
}

const PAGE_WAIT_MS = 100
const PAGE_GIVE_UP_MS = 15_000

// Prints a page opened in a new tab once it has loaded and its fonts are ready, so the print has the real letters.
function printWhenReady(page, waited = 0) {
  let ready = false
  try {
    ready = page.location.href !== 'about:blank' && page.document.readyState === 'complete'
  } catch {
    ready = false
  }
  if (ready) return page.document.fonts.ready.then(() => page.print()).catch(() => say('The page opened, but it could not be printed from here. Use the print command of the new tab.'))
  if (waited < PAGE_GIVE_UP_MS) setTimeout(() => printWhenReady(page, waited + PAGE_WAIT_MS), PAGE_WAIT_MS)
}

export function openPage(address) {
  window.open(address, '_blank', 'noopener,noreferrer')
}

export function printPage(address) {
  const page = window.open(address, '_blank')
  if (!page) return say('Your browser blocked the new tab. Allow pop-ups for TESTY, then try again.')
  printWhenReady(page)
}
