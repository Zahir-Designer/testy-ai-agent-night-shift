// After a resume, says plainly which saved work was reused and which step carried on, so a person (or a judge)
// can see that nothing finished was repeated. Used only when the shift is being resumed.
// Finished steps are reused one by one while the roles run, so their number is not known when the first step starts.
// The opening line therefore leaves it out, and the closing line gives the true count.
const MAX_NAMES = 8

function listOf(names) {
  const shown = names.slice(0, MAX_NAMES).join(', ')
  return names.length > MAX_NAMES ? `${shown} and ${names.length - MAX_NAMES} more` : shown
}

const countOf = (names, word) => `${names.length} ${word}${names.length === 1 ? '' : 's'}${names.length > 0 ? ` (${listOf(names)})` : ''}`

export function createResumeNotes(log, { active }) {
  const reusedRoles = []
  const reusedSteps = []
  let continuedAt = null

  return {
    reusedRoles(patrolKey, roleIds) {
      if (active) reusedRoles.push(...roleIds.map(id => `${patrolKey}/${id}`))
    },
    reused(key) {
      if (active) reusedSteps.push(key)
    },
    // The first step that really runs is where the shift carried on.
    started(key) {
      if (!active || continuedAt) return
      continuedAt = key
      log('Shift', `Resumed: reused ${countOf(reusedRoles, 'finished role')}; continuing with step ${key}`)
    },
    // What was saved about this resume, for shift.json and the report. The counts are final here.
    finish() {
      if (!active) return null
      const outcome = continuedAt ? `continued at step ${continuedAt}` : 'there was no step left to continue'
      log('Shift', `Resumed: reused ${countOf(reusedRoles, 'finished role')} and ${countOf(reusedSteps, 'finished step')}; ${outcome}`)
      return { reusedRoles: [...reusedRoles], reusedSteps: reusedSteps.length, continuedAt }
    }
  }
}
