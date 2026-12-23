// The morning report people share after a shift: data in, one complete HTML text out. The page opens without TESTY and asks
// the internet for nothing: styles, both fonts, icons and the picture are inside it, and it has no script.
// Words come from the results (`buildMorningReport` plus the shift's log); a missing number is "not recorded".
// This file only gathers the facts once and puts the parts in order; each part lives in its own `report-*.mjs`.
import { codeHtml } from './report-code.mjs'
import { gatherFacts } from './report-facts.mjs'
import { foundHtml } from './report-found.mjs'
import { needsHtml } from './report-needs.mjs'
import { notesHtml } from './report-notes.mjs'
import { shiftHtml } from './report-shift.mjs'
import { reportCss } from './report-style.mjs'
import { topHtml } from './report-top.mjs'

export { stopsOf } from './report-facts.mjs'

// The content policy for this page only; the route sends it as a header.
export const REPORT_CONTENT_POLICY = "default-src 'none'; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"

function section(n, name, body, extraClass = '') {
  const attribute = extraClass === '' ? '' : ` class="${extraClass}"`
  return `<section${attribute}><p class="mark">[ <b>0${n}</b> / 05 ]<span>${name}</span></p>${body}</section>`
}

export function buildReportPage(input) {
  const facts = gatherFacts(input)
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TESTY morning report, ${facts.c(facts.dateText)}</title>
<style>
${reportCss(facts.assets)}
</style></head><body><main>
${topHtml(facts)}
${section(1, 'What needs you', needsHtml(facts))}
${section(2, 'What TESTY found', foundHtml(facts), 'new')}
${section(3, 'How the shift went', shiftHtml(facts))}
${section(4, 'Good to know', notesHtml(facts), 'new')}
${section(5, 'For developers: the exact changes', codeHtml(facts))}
<footer><p>Every number comes from recorded test runs. Times are in ${facts.c(facts.zone)}.</p></footer>
</main></body></html>
`
}
