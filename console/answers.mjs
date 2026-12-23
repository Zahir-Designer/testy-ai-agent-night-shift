// The person's own answers about each problem of a shift: right, a false alarm, or later. They are opinions, so they live
// in runs/<id>/answers.json beside the measured files and are never read by anything that counts or judges.
import { SUSPECTS } from '../crew/suspects.mjs'
import { HttpError, onlyFields } from './guard.mjs'
import { InputError } from './input-error.mjs'
import { readShift } from './shift-state.mjs'

const FILE = 'answers.json'
const ANSWERS = ['correct', 'false-alarm', 'later']
const isProblem = value => SUSPECTS.some(suspect => suspect.id === value)

// Whatever is damaged or unknown in the file is left out: a bad answers file never breaks a report.
export function readAnswers(store) {
  let saved = null
  try {
    saved = store.readJson(FILE)
  } catch {
    return {}
  }
  const entries = saved && typeof saved === 'object' && !Array.isArray(saved) ? Object.entries(saved) : []
  return Object.fromEntries(entries.filter(([problem, answer]) => isProblem(problem) && ANSWERS.includes(answer)))
}

function parseAnswer(body) {
  onlyFields(body, ['problem', 'answer'])
  if (!isProblem(body.problem)) throw new InputError('That is not a problem of this shift.')
  if (body.answer !== null && !ANSWERS.includes(body.answer)) throw new InputError('Answer correct, false alarm or later, or null to clear it.')
  return { problem: body.problem, answer: body.answer }
}

export function saveAnswer(ctx, id, body) {
  const entry = readShift(ctx.runsDir, id)
  if (!entry) throw new HttpError(404, 'There is no such shift.')
  const { problem, answer } = parseAnswer(body)
  const answers = readAnswers(entry.store)
  if (answer === null) delete answers[problem]
  else answers[problem] = answer
  entry.store.writeJson(FILE, answers)
  return { answers }
}
