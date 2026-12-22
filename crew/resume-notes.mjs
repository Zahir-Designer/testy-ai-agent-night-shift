// After a resume, says plainly which saved work was reused and which step carried on, so a person (or a judge)
// can see that nothing finished was repeated. Used only when the shift is being resumed.
const MAX_NAMES = 8

function listOf(names) {
  const shown = names.slice(0, MAX_NAMES).join(', ')
  return names.length > MAX_NAMES ? `${shown} and ${names.length - MAX_NAMES} more` : shown
}

export function createResumeNotes(log, { active }) {
  const reusedRoles = []
  const reusedSteps = []
  let continuedAt = null

  const sentence = () => `Resumed: reused ${reusedRoles.length} finished role${reusedRoles.length === 1 ? '' : 's'}${reusedRoles.length > 0 ? ` (${listOf(reusedRoles)})` : ''}`
    + ` and ${reusedSteps.length} finished step${reusedSteps.length === 1 ? '' : 's'}${reusedSteps.length > 0 ? ` (${listOf(reusedSteps)})` : ''}`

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
      log('Shift', `${sentence()}; continuing with step ${key}`)
    },
    // What was saved about this resume, for shift.json and the report.
    finish() {
      if (!active) return null
      if (!continuedAt) log('Shift', `${sentence()}; there was no step left to continue`)
      return { reusedRoles: [...reusedRoles], reusedSteps: reusedSteps.length, continuedAt }
    }
  }
}
