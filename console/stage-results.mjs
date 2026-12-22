// What each stage of the live shift found, in plain words, from the results the crew saved for the latest round.
// A stage that has not finished has no saved result and gets none: nothing here is guessed. No test id, setting
// name or command flag appears in a result; the Setup screen explains those.
import { patrolKey } from '../crew/roles/common.mjs'
import { plural } from './public/format.js'

const CAUSE_WORDS = { 'shared-data': 'shared data', 'early-check': 'checked too early', 'app-bug': 'app bug', inconclusive: 'not explained yet' }
const REPAIRED = new Set(['patched', 'reused'])
const NOT_YET = new Set(['needs-human', 'waiting', 'error'])

const countWhere = (items, test) => items.filter(test).length

function investigatorResult(found) {
  const causes = Object.values(found).map(item => item?.cause).filter(Boolean)
  if (causes.length === 0) return null
  const parts = Object.entries(CAUSE_WORDS).map(([cause, words]) => [countWhere(causes, item => item === cause), words]).filter(([count]) => count > 0)
  return `Looked at ${plural(causes.length, 'test')}: ${parts.map(([count, words]) => `${count} ${words}`).join(', ')}.`
}

function fixerResult(found) {
  const items = Object.values(found)
  const left = items.filter(item => item.status === 'not-repaired')
  const sentences = [
    [countWhere(items, item => REPAIRED.has(item.status)), count => `Tirion repaired ${plural(count, 'test')}.`],
    [countWhere(left, item => item.cause === 'app-bug'), count => `${plural(count, 'app bug')} left for you.`],
    [countWhere(left, item => item.cause !== 'app-bug'), count => `${plural(count, 'test')} left alone, because the cause is not clear.`],
    [countWhere(items, item => NOT_YET.has(item.status)), count => `${plural(count, 'test')} not repaired yet.`]
  ].filter(([count]) => count > 0).map(([count, say]) => say(count))
  return sentences.length > 0 ? sentences.join(' ') : 'Nothing needed repairing.'
}

function verifierResult(found) {
  const items = Object.values(found)
  const proved = countWhere(items, item => item.status === 'verified')
  const turnedDown = countWhere(items, item => item.status === 'rejected')
  const sentences = [
    [proved, count => `${plural(count, 'repair')} proved.`],
    [turnedDown, count => `${plural(count, 'repair')} turned down.`],
    [items.length - proved - turnedDown, count => `${plural(count, 'repair')} could not be checked.`]
  ].filter(([count]) => count > 0).map(([count, say]) => say(count))
  return sentences.length > 0 ? sentences.join(' ') : 'There was no repair to check.'
}

function publisherResult(found, { store, patrol }) {
  const state = store.readJson('publish/state.json')
  if (state?.patrol !== patrol.n) return null
  if (!state.on) return 'Publishing is off, so nothing was pushed.'
  if (!found) return null
  const published = countWhere(Object.values(found), item => item.status === 'published')
  return published > 0 ? `${plural(published, 'repair')} put on a branch with a draft pull request.` : 'Nothing was published.'
}

function gatekeeperResult(found) {
  const status = found.gate?.status
  if (status === 'passed') return 'SonarQube passed.'
  return status === 'failed' ? 'SonarQube failed.' : 'SonarQube gave no clear answer.'
}

// [the saved file, whether it must exist, how to say it]. A new stage is one more line.
const READERS = {
  investigator: ['investigator', true, investigatorResult],
  fixer: ['fixer', true, fixerResult],
  verifier: ['verifier', true, verifierResult],
  publisher: ['publisher', false, publisherResult],
  gatekeeper: ['gatekeeper', true, gatekeeperResult]
}

export function stageResult(stageId, store, patrol) {
  const reader = patrol ? READERS[stageId] : null
  if (!reader) return null
  const [file, required, say] = reader
  const found = store.readJson(`patrols/${patrolKey(patrol.n)}/${file}.json`)
  if (!found && required) return null
  return say(found, { store, patrol })
}
