// At the start of every session the shift asks Tirion one tiny question, so an expired sign-in is noticed before the first
// repair is attempted and said plainly in the log. Whatever the answer, the shift carries on with its investigation.

const unusable = error => ({ answering: false, kind: 'failed', reason: `The sign-in check could not run (${error.message}).`, step: 'look at the message above, then check again.' })

async function ask({ deps, config, signal }) {
  try {
    return await deps.checkTirionSignIn({ settings: deps.tirionSettings, timeoutMs: config.tirionCheckTimeoutMs, signal })
  } catch (error) {
    return signal.aborted ? null : unusable(error)
  }
}

// `patrol` is the round the check belongs to: the unfinished one when a shift is resumed, otherwise the next.
export async function checkTirionAtStart(env, patrol) {
  const { deps, log, signIn } = env
  if (!deps.tirionSettings) return log('Shift', 'Tirion check skipped: TESTY_TIRION_BIN is not set.')
  const answer = await ask(env)
  if (!answer) return
  if (answer.answering) {
    log('Shift', `Tirion check: ${answer.message}.`)
    return signIn.answering('Shift')
  }
  if (answer.kind !== 'sign-in') return log('Shift', `Tirion check: ${answer.reason} Step: ${answer.step} Repairs will still try.`)
  signIn.found({ reason: answer.reason, step: answer.step, patrol })
  log('Shift', `Tirion sign-in problem: ${answer.reason} Step: ${answer.step} The investigation carries on; repairs are waiting for the sign-in.`)
}
