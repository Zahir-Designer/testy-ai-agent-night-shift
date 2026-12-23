// What the shift knows about Tirion's model sign-in, saved so a restart and the morning report see the same thing.
// One record: when the problem began, what it is, the step to take, the round that last met it, and when it was solved.
// Only fixed text from tirion-sign-in.mjs is kept here: never a session, a token or an account name.
const FILE = 'tirion/sign-in.json'

export const readSignIn = store => store.readJson(FILE)

const isOpen = record => Boolean(record) && !record.solvedAt

export function createSignInNotes(store, log) {
  const save = record => store.writeJson(FILE, record)

  return {
    // True when this round already met the problem, so another call now would only fail the same way.
    blocks: patrol => {
      const record = readSignIn(store)
      return isOpen(record) && record.patrol === patrol
    },
    // The problem was met in `patrol`, by the start-of-shift check or by a repair call.
    found({ reason, step, patrol }) {
      const earlier = readSignIn(store)
      const since = isOpen(earlier) ? earlier.since : new Date().toISOString()
      save({ since, reason, step, patrol })
    },
    // Tirion answered. If a problem was open, it is solved now.
    answering(role) {
      const record = readSignIn(store)
      if (!isOpen(record)) return
      save({ ...record, solvedAt: new Date().toISOString() })
      log(role, `Tirion answered again; the sign-in problem that began at ${record.since} is solved.`)
    }
  }
}
