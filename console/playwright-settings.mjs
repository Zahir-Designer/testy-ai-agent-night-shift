// Finds the Playwright settings file that belongs to one test file inside the isolated copy of a project.
// The test's own folder is searched first, then each folder above it, up to and including the top folder of the copy.
import { realpath, stat } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'

// The extensions Playwright itself accepts, in the order it tries them.
export const SETTINGS_NAMES = ['ts', 'js', 'mts', 'mjs', 'cts', 'cjs'].map(extension => `playwright.config.${extension}`)

function isInside(top, target) {
  const path = relative(top, target)
  return path === '' || !(path === '..' || path.startsWith(`..${sep}`) || isAbsolute(path))
}

// The test's folder, then each folder above it. Nothing outside `top` is ever listed.
function foldersUp(top, file) {
  const folders = []
  let folder = dirname(resolve(top, file))
  while (isInside(top, folder)) {
    folders.push(folder)
    if (folder === top) break
    folder = dirname(folder)
  }
  return folders
}

// A regular file whose real place is inside the copy. A link that leads outside is not one.
async function isRegularFileInside(realTop, candidate) {
  try {
    const real = await realpath(candidate)
    return isInside(realTop, real) && (await stat(real)).isFile()
  } catch {
    return false
  }
}

async function settingsIn(realTop, folder) {
  for (const name of SETTINGS_NAMES) {
    const candidate = join(folder, name)
    if (await isRegularFileInside(realTop, candidate)) return candidate
  }
  return null
}

// `top` is the top folder of the copy and `file` the test file, relative to it.
// Resolves to the full path of the nearest settings file, or null when there is none.
export async function findPlaywrightSettings({ top, file }) {
  const realTop = await realpath(top)
  const root = resolve(top)
  for (const folder of foldersUp(root, file)) {
    const found = await settingsIn(realTop, folder)
    if (found) return found
  }
  return null
}
