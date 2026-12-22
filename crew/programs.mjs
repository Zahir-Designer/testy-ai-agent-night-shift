// Starts system programs (git, patch) from fixed, system-owned folders, never by searching PATH,
// so a program planted in a writable folder can never be run in their place.
import { constants, accessSync, statSync } from 'node:fs'
import { join } from 'node:path'

export const TRUSTED_DIRS = ['/usr/bin', '/bin']
const GROUP_OR_OTHER_WRITABLE = 0o022

function isTrustedFile(path) {
  try {
    const info = statSync(path)
    if (!info.isFile() || (info.mode & GROUP_OR_OTHER_WRITABLE) !== 0) return false
    accessSync(path, constants.X_OK)
    return true
  } catch {
    return false
  }
}

export function findProgram(name, dirs = TRUSTED_DIRS) {
  const found = dirs.map(dir => join(dir, name)).find(isTrustedFile)
  if (!found) throw new Error(`TESTY needs "${name}", but it is not installed in ${dirs.join(' or ')}. Install it there and try again.`)
  return found
}

// The child sees nothing from the caller's environment: no tokens, no PATH, no git configuration.
export function minimalEnvironment(dirs = TRUSTED_DIRS) {
  return { PATH: dirs.join(':'), LC_ALL: 'C', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' }
}
