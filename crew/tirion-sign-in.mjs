// Is Tirion's model sign-in still good? One tiny real call answers that, and a failed call is read for the same cause.
// Everything said here is fixed text: what Tirion printed (a session name, an account) is never repeated.
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runTirion } from './tirion.mjs'

export const SIGN_IN_CHECK_DEFAULTS = { timeoutMs: 60_000 }

const CHECK_TASK = 'TESTY sign-in check. Reply with the single word "ready". Do not use any tool and do not change any file.'

// A new cause is a new line here. The first line that matches is the one reported.
const SIGN_IN_PROBLEMS = [
  {
    pattern: /couldn'?t find your sign-in|USER environment variable is missing/i,
    reason: "Tirion could not find its model sign-in, because the shift's settings do not hand it the USER variable.",
    step: 'add USER to TESTY_TIRION_PASS_ENV in .env, then check again.'
  },
  {
    pattern: /isn'?t signed in|not signed in|sign-in (has )?expired|session (has )?expired|auth login/i,
    reason: "Tirion's model sign-in has expired or is missing.",
    step: 'sign in to Tirion again on this computer (for example with `claude auth login`), then check again.'
  }
]

// Only Tirion's own error output is read, and only for a run that did not finish.
export function signInProblem(run) {
  if (run.status === 'succeeded') return null
  const found = SIGN_IN_PROBLEMS.find(({ pattern }) => pattern.test(run.error ?? ''))
  return found ? { reason: found.reason, step: found.step } : null
}

function describeFailure(run, timeoutMs) {
  const problem = signInProblem(run)
  if (problem) return { kind: 'sign-in', ...problem }
  if (run.timedOut) {
    return { kind: 'timeout', reason: 'Tirion did not answer a tiny question in time.', step: `Tirion did not answer within ${Math.round(timeoutMs / 1000)} seconds. Check your internet connection, then check again.` }
  }
  return { kind: 'failed', reason: 'Tirion could not answer a tiny question.', step: `Tirion stopped with an error (exit code ${run.exitCode}). Run the Tirion program by hand once to see why, then check again.` }
}

// One call, in an empty temporary folder so nothing of the project can be read or changed, with a short time limit and no
// reconnecting: a dropped connection is itself a reason to look. Never throws for a Tirion that is down.
export async function checkTirionSignIn({ settings, run = runTirion, timeoutMs = SIGN_IN_CHECK_DEFAULTS.timeoutMs, signal }) {
  const cwd = await mkdtemp(join(tmpdir(), 'testy-signin-check-'))
  try {
    const result = await run({ settings, task: CHECK_TASK, cwd, timeoutMs, signal, reconnect: { maxAttempts: 0 } })
    if (result.status === 'succeeded') return { answering: true, message: 'signed in and answering' }
    return { answering: false, ...describeFailure(result, timeoutMs) }
  } finally {
    await rm(cwd, { recursive: true, force: true })
  }
}
