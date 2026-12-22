import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const HASHED = ['demo', 'sample/support']
const SOURCE = /\.(mjs|js|html|css|json)$/

function filesUnder(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : filesUnder(path)
    return SOURCE.test(entry.name) ? [path] : []
  })
}

// A short hash of the app fixture's own source (the demo app and the sample support code), so a
// finding says exactly which app build it was measured against. Test files are not part of it.
export function appFixtureHash(repoRoot) {
  const hash = createHash('sha256')
  for (const name of HASHED) {
    for (const path of filesUnder(join(repoRoot, name)).sort()) {
      hash.update(path.slice(repoRoot.length)).update('\0').update(readFileSync(path)).update('\0')
    }
  }
  return hash.digest('hex').slice(0, 12)
}
