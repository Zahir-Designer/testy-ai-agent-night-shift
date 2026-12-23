// The words of the report page. They follow the measured results: nothing here names a test, an app or a night.
// The title and the sentences of each cause live in one table; a cause that is not in it falls back to `plainWords`.

export const CAUSES = {
  'shared-data': {
    title: 'Two tests shared the same data',
    lead: 'Each test passes alone. Together, one of them fails.',
    found: 'Found a cause: two tests share data',
    foundNote: 'One test changed something that another test then relied on.',
    changed: 'Each test now sets up its own data, so none depends on another.',
    needTitle: 'Review the repair',
    next: 'Review the repair and merge it if you agree.'
  },
  'early-check': {
    title: 'The test looked too early',
    lead: 'This is the hard kind: it can pass some runs and fail others, so it is easy to ignore.',
    found: 'Found a cause: a test looked too early',
    foundNote: 'The test checked the screen before the app had finished.',
    changed: 'The test now waits until the app has really finished, instead of waiting a fixed time.',
    needTitle: 'Review the repair',
    next: 'Review the repair and merge it if you agree.'
  },
  'app-bug': {
    title: 'The app has a bug',
    lead: 'The test is right and the app is wrong, so TESTY did not touch the test.',
    found: 'Found a bug in the app',
    foundNote: 'The test is right and the app is wrong. TESTY left that test alone.',
    unchanged: 'Nothing. The test is right, so TESTY left it alone.',
    needTitle: 'Fix the bug in the app',
    needText: 'A developer needs to fix the app. The test will pass by itself when the app works.',
    next: 'Fix the app. This test will pass by itself when the app works.'
  },
  inconclusive: {
    title: 'TESTY is not sure yet',
    lead: 'TESTY cannot yet say why this test fails, so it changed nothing.',
    found: 'Could not explain a failure yet',
    foundNote: 'TESTY said "not sure" and will try again.',
    needTitle: 'Take a closer look',
    needText: 'TESTY could not explain this test yet. It needs more evidence or a person.',
    next: 'TESTY collects more evidence in the next round.'
  }
}

const UNKNOWN = { title: 'A problem TESTY has no name for yet', found: 'Found a problem', needTitle: 'Take a closer look', next: 'Read the evidence in the full log.' }

// The entry for a cause. An unknown cause says what `plainWords` said, or the log's own words.
export const causeEntry = (cause, fallbackText = '') => CAUSES[cause] ?? { ...UNKNOWN, lead: fallbackText, foundNote: fallbackText, needText: fallbackText }

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
export const numberWord = count => NUMBER_WORDS[count] ?? String(count)
const capital = text => text.charAt(0).toUpperCase() + text.slice(1)

const pick = (count, one, many) => (count === 1 ? one : many)
const counted = count => capital(numberWord(count))

// One sentence for each count that is not zero, in this order.
const SENTENCES = [
  ['repaired', n => `${counted(n)} ${pick(n, 'test', 'tests')} repaired.`],
  ['bugs', n => `${counted(n)} ${pick(n, 'bug needs', 'bugs need')} you.`],
  ['unsure', n => `${counted(n)} ${pick(n, 'test needs', 'tests need')} a closer look.`],
  ['other', n => `${counted(n)} other ${pick(n, 'thing needs', 'things need')} you.`]
]

function quietHeadline({ measured, running }) {
  if (measured === 0) return 'Nothing has been measured yet.'
  return running ? 'Nothing has failed yet.' : 'Nothing failed tonight.'
}

// `repaired` counts verified repairs only. The headline is made from the counts, never from a template of one night.
export function headline(tally) {
  const sentences = SENTENCES.filter(([key]) => tally[key] > 0).map(([key, say]) => say(tally[key]))
  if (sentences.length === 0) return quietHeadline(tally)
  if (tally.bugs + tally.unsure + tally.other === 0) sentences.push('Nothing else needs you.')
  return sentences.join(' ')
}

const TIMES = new Map([[1, 'once'], [2, 'twice']])
export const times = count => TIMES.get(count) ?? `${count} times`

// When the sentence starts with the name of a measured test, the name is put in quotation marks.
export function quoteLeadingTest(text, tests) {
  const names = tests.filter(name => typeof name === 'string' && name !== '' && text.startsWith(name) && !/\w/.test(text.charAt(name.length)))
  const longest = names.sort((a, b) => b.length - a.length)[0]
  return longest === undefined ? text : `"${longest}"${text.slice(longest.length)}`
}

const ANSWERS = { correct: 'Correct', 'false-alarm': 'False alarm', later: 'Look later' }
export const answerWords = answer => ANSWERS[answer] ?? null
