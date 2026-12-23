// Part 1 of the page, "What needs you": app bugs first, then repairs to review, then tests TESTY is unsure about.
import { prLink, sonarSentence } from './report-text.mjs'

const appFileOf = need => /`(\w[\w./-]*)`/.exec(need ?? '')?.[1]

function bugNeed(c, { problem, entry }) {
  return { title: entry.needTitle, text: entry.needText ?? entry.lead, right: `<em>${c(appFileOf(problem.need) ?? problem.file)}</em>` }
}

function repairNeed(c, { problem, entry }) {
  return {
    title: 'Review the repair',
    text: `${entry.title}. ${sonarSentence(problem)} Merge it if you agree.`,
    right: prLink(c, problem) ?? '<em>Code change in part 5</em>'
  }
}

function unsureText(problem, entry) {
  if (problem.patch?.verdict === 'rejected') return 'TESTY turned its repair down, so this test still needs a person.'
  if (problem.patch) return 'A repair was proposed but is not proved yet.'
  return entry.needText ?? entry.lead
}

function unsureNeed(c, { problem, entry }) {
  return { title: entry.needTitle, text: unsureText(problem, entry), right: `<em>${c(problem.file)}</em>` }
}

const generalNeed = text => ({ title: 'Something else needs you', text, right: '' })

function collectNeeds({ failedOnes, morning, c }) {
  const withFlag = flag => failedOnes.filter(item => item.flags[flag])
  return [
    ...withFlag('bug').map(item => bugNeed(c, item)),
    ...withFlag('repaired').map(item => repairNeed(c, item)),
    ...withFlag('unsure').map(item => unsureNeed(c, item)),
    ...(morning.generalNeeds ?? []).map(generalNeed)
  ]
}

const needRow = c => (item, index) => `<li><i>${index + 1}</i><div><strong>${c(item.title)}</strong><span>${c(item.text)}</span></div>${item.right}</li>`

function nothingToDo(tally) {
  const words = tally.measured === 0 ? 'Nothing has been measured yet, so there is nothing for you to do.' : 'Nothing is left for you to do.'
  return `<p class="empty">${words}</p>`
}

export function needsHtml(facts) {
  const needs = collectNeeds(facts)
  if (needs.length === 0) return nothingToDo(facts.tally)
  return `<ol class="do">${needs.map(needRow(facts.c)).join('')}</ol>`
}
