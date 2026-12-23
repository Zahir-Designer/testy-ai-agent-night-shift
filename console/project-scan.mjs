// Finds the Playwright test files in a local folder by reading their import lines. Nothing in the folder is run to list it.
import { readFile, readdir, realpath, stat } from 'node:fs/promises'
import { isAbsolute, join, relative } from 'node:path'
import { InputError } from './input-error.mjs'
import { importsPlaywright } from './playwright-import.mjs'

export const SCAN_LIMITS = { maxFiles: 200, maxDepth: 6, maxFileBytes: 200_000, maxTitles: 50 }

const SKIPPED_FOLDERS = new Set(['node_modules', '.git', 'dist', 'build', 'test-results', 'playwright-report'])
const TEST_FILE = /\.(?:spec|test)\.(?:[cm]?[jt]s|[jt]sx)$/
// One branch per quote kind, each reading up to its own closing quote, so no text can be matched in two ways.
const TEST_TITLE = /\btest(?:\.only)?\(\s*(?:'([^'\n]+)'|"([^"\n]+)"|`([^`\n]+)`)/g

// The folder must be an absolute path to a real folder. The real path (links resolved) is what TESTY uses from here on.
export async function resolveFolder(folder) {
  if (typeof folder !== 'string' || folder.trim() === '' || folder.includes('\0')) throw new InputError('Write the full path of your project folder, such as /Users/you/my-project.')
  if (!isAbsolute(folder.trim())) throw new InputError('Write the full path, starting with /, so there is no doubt which folder is meant.')
  try {
    const real = await realpath(folder.trim())
    if (!(await stat(real)).isDirectory()) throw new Error('not a folder')
    return real
  } catch {
    throw new InputError('That folder does not exist, or is not a folder.')
  }
}

async function* walk(root, folder, depth) {
  if (depth > SCAN_LIMITS.maxDepth) return
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    if (entry.isDirectory() && !SKIPPED_FOLDERS.has(entry.name)) yield* walk(root, join(folder, entry.name), depth + 1)
    else if (entry.isFile() && TEST_FILE.test(entry.name)) yield join(folder, entry.name)
  }
}

function listTitles(text) {
  const titles = [...text.matchAll(TEST_TITLE)].map(match => match[1] ?? match[2] ?? match[3]).slice(0, SCAN_LIMITS.maxTitles)
  return titles.length > 0 ? { tests: titles } : null
}

async function describeFile(folder, path) {
  if (!(await importsPlaywright(folder, path))) return null
  return listTitles(await readFile(path, 'utf8'))
}

// Playwright test files under `folder`, as `{ file, tests }` with `file` relative to the folder.
export async function findTestFiles(folder) {
  const found = []
  for await (const path of walk(folder, folder, 0)) {
    if (found.length >= SCAN_LIMITS.maxFiles) break
    const info = await stat(path)
    if (info.size > SCAN_LIMITS.maxFileBytes) continue
    const described = await describeFile(folder, path)
    if (described) found.push({ file: relative(folder, path).split('\\').join('/'), ...described })
  }
  return found.sort((a, b) => a.file.localeCompare(b.file))
}
