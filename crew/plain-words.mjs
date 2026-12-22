// One short sentence per finding for a reader who does not write code (rule book section 6).
// A new cause is one more entry here; nothing else changes.
const SENTENCES = {
  'shared-data': finding => {
    const shared = finding.sharedRecord
    return shared
      ? `"${shared.suffered}" sometimes fails only because "${shared.changedBy}" had already changed the same record, so the app is fine and the tests get in each other's way.`
      : 'Two tests used the same record, so one of them sometimes found it already changed by the other; the app is fine and the tests get in each other\'s way.'
  },
  'early-check': () => 'The test sometimes looks at the screen before the app has finished saving, so it reports a failure although the app works.',
  'app-bug': () => 'The test is right and the app is wrong: the app did not do what it was asked, so the test fails every time and a developer needs to fix the app.',
  inconclusive: () => 'TESTY cannot yet say why this test fails, or whether it fails at all, so it changed nothing.'
}

export function plainWords(finding) {
  const sentence = SENTENCES[finding.cause]
  return sentence ? sentence(finding) : 'TESTY found something it has no plain description for yet; read the evidence below.'
}
