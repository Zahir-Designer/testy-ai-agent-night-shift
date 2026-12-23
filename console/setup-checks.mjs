// The Setup screen's readiness check. The Tirion sign-in question is a real, slow call, so its answer is remembered for a
// while: a page refresh must not ask it again. "Check again" is the one thing that asks it afresh.
import { runChecks } from '../crew/check.mjs'
import { checkTirionSignIn } from '../crew/tirion-sign-in.mjs'

export const SIGN_IN_MEMORY_MS = 10 * 60_000

export function createSetupChecks({ env, now = Date.now, memoryMs = SIGN_IN_MEMORY_MS, check = runChecks, askTirion = checkTirionSignIn }) {
  let remembered = null

  function forgetIfFailed(answer) {
    answer.catch(() => {
      if (remembered?.answer === answer) remembered = null
    })
  }

  function rememberedSignIn(settings) {
    if (remembered && now() - remembered.at < memoryMs) return remembered.answer
    const answer = askTirion({ settings })
    remembered = { at: now(), answer }
    forgetIfFailed(answer)
    return answer
  }

  return {
    run({ fresh = false } = {}) {
      if (fresh) remembered = null
      return check({ env, tirionSignIn: rememberedSignIn })
    }
  }
}
