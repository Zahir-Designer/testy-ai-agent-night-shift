export const ROLES = ['Shift', 'Investigator', 'Fixer', 'Verifier', 'Gatekeeper', 'Reporter']

// One readable line per event: ISO timestamp, role, message. Structured detail goes into step files.
export function createLog(store, { echo = false, now = () => new Date() } = {}) {
  return (role, message) => {
    const line = `${now().toISOString()} [${role.padEnd(12)}] ${message}\n`
    store.append('night-shift.log', line)
    if (echo) process.stdout.write(line)
  }
}
