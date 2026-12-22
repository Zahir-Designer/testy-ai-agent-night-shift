// One short paragraph per finding for a reader who does not write code (rule book section 6).
// The words follow the measured counts: "sometimes" is only said of a test that failed in some runs, and never of one
// that failed every time. A new cause is one more entry here; nothing else changes.
const ofRuns = (failed, attempts) => `${failed} of ${attempts} run${attempts === 1 ? '' : 's'}`

const WHERE = { alone: 'when run alone', together: 'when run with the other tests' }

const rowFor = (counts, setup, test) => counts.find(row => row.setup === setup && row.test === test && row.attempts > 0)

const SETTLED = 'The app is fine. The tests get in each other\'s way.'

// The test that suffered is said to pass alone only when it did not fail in any measured run alone.
function aloneRuns(counts, test) {
  const alone = rowFor(counts, 'alone', test)
  return alone?.failed === 0 ? ofRuns(alone.passed, alone.attempts) : null
}

function sharedDataWords({ suffered, changedBy }, counts) {
  const together = rowFor(counts, 'together', suffered)
  const alone = aloneRuns(counts, suffered)
  if (!together || together.failed === 0) return `"${suffered}" fails only when "${changedBy}" has already changed the same record. ${SETTLED}`
  const togetherRuns = ofRuns(together.failed, together.attempts)
  if (together.failed < together.attempts) {
    return [`"${suffered}" sometimes fails (${togetherRuns}) when "${changedBy}" has already changed the same record.`, alone && `It passes alone (${alone}).`, SETTLED].filter(Boolean).join(' ')
  }
  const afterwards = `fails every time after "${changedBy}" has run (${togetherRuns}).`
  return (alone ? [`"${suffered}" passes alone (${alone}).`, `It ${afterwards}`, SETTLED] : [`"${suffered}" ${afterwards}`, SETTLED]).join(' ')
}

// The failing row with the most failures stands for the test; its setup says where it failed.
function earlyCheckWords(counts) {
  const failing = counts.filter(row => row.failed > 0 && row.attempts > 0).sort((a, b) => b.failed - a.failed)[0]
  const looks = 'looks at the screen before the app has finished saving'
  if (!failing) return `The test ${looks}, so it can report a failure although the app works.`
  const where = WHERE[failing.setup] ?? 'in some setups'
  if (failing.failed === failing.attempts) return `The test ${looks}. It failed every time (${ofRuns(failing.failed, failing.attempts)}) ${where}. The app works.`
  return `The test sometimes ${looks}. It failed in ${ofRuns(failing.failed, failing.attempts)} ${where}. The app works.`
}

const SENTENCES = {
  'shared-data': (finding, counts) => finding.sharedRecord
    ? sharedDataWords(finding.sharedRecord, counts)
    : `Two tests used the same record, so one of them failed after the other had changed it. ${SETTLED}`,
  'early-check': (_finding, counts) => earlyCheckWords(counts),
  'app-bug': () => 'The test is right and the app is wrong. The app did not do what it was asked, so the test fails every time. A developer needs to fix the app.',
  inconclusive: () => 'TESTY cannot yet say why this test fails, or whether it fails at all, so it changed nothing.'
}

// `counts` are the measured rows of the test's runs; they default to the ones saved with the finding.
export function plainWords(finding, counts = finding.counts ?? []) {
  const sentence = SENTENCES[finding.cause]
  return sentence ? sentence(finding, counts) : 'TESTY found something it has no plain description for yet; read the evidence below.'
}
