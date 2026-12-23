// Tells whether a file really imports Playwright's test library, directly or through relative imports inside the project folder.
import { readFile, realpath, stat } from 'node:fs/promises'
import { dirname, isAbsolute, relative, resolve } from 'node:path'

export const IMPORT_LIMITS = { maxDepth: 4, maxFileBytes: 200_000 }

const PLAYWRIGHT_PACKAGE = '@playwright/test'
const NODE_TEST = /^(?:node:)?test$/
const EXTENSIONS = ['', '.mjs', '.js', '.cjs', '.ts', '.mts', '.cts', '.tsx', '.jsx']
// Comments and quoted text are read as single tokens, so words inside them are never mistaken for code.
const TOKEN = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`(?:[^`\\]|\\[\s\S])*`|[A-Za-z_$][\w$]*|\S/g

// The quoted names that follow `import` or `from`, such as `import './a.mjs'` and `export { x } from './b.mjs'`.
export function moduleSpecifiers(text) {
  const specifiers = []
  let previous = ''
  for (const match of text.matchAll(TOKEN)) {
    const [token] = match
    if (token.startsWith('//') || token.startsWith('/*')) continue
    const quoted = match[1] ?? match[2]
    if (quoted !== undefined && (previous === 'from' || previous === 'import')) specifiers.push(quoted)
    previous = token
  }
  return specifiers
}

function isPlaywright(specifier) {
  return specifier === PLAYWRIGHT_PACKAGE || specifier.startsWith(`${PLAYWRIGHT_PACKAGE}/`)
}

function isInside(root, path) {
  const way = relative(root, path)
  return way !== '' && !way.startsWith('..') && !isAbsolute(way)
}

async function readableFile(path) {
  try {
    const info = await stat(path)
    return info.isFile() && info.size <= IMPORT_LIMITS.maxFileBytes
  } catch {
    return false
  }
}

// The real file a relative import means, or null when it is missing or its real path is outside the folder.
async function resolveImport(root, fromFile, specifier) {
  if (!specifier.startsWith('./') && !specifier.startsWith('../')) return null
  const base = resolve(dirname(fromFile), specifier)
  const candidates = [...EXTENSIONS.map(extension => base + extension), ...EXTENSIONS.slice(1).map(extension => resolve(base, `index${extension}`))]
  for (const candidate of candidates) {
    if (!isInside(root, candidate) || !(await readableFile(candidate))) continue
    const real = await realpath(candidate)
    return isInside(root, real) ? real : null
  }
  return null
}

async function readSpecifiers(path) {
  try {
    return moduleSpecifiers(await readFile(path, 'utf8'))
  } catch {
    return []
  }
}

async function reachesPlaywright(root, path, depth, visited) {
  visited.add(path)
  const specifiers = await readSpecifiers(path)
  if (specifiers.some(isPlaywright)) return true
  if (depth >= IMPORT_LIMITS.maxDepth) return false
  for (const specifier of specifiers) {
    const target = await resolveImport(root, path, specifier)
    if (target && !visited.has(target) && await reachesPlaywright(root, target, depth + 1, visited)) return true
  }
  return false
}

// True when a real import statement in `file` leads to `@playwright/test`. A file that imports `node:test` is a Node test, never a Playwright one.
export async function importsPlaywright(root, file) {
  const specifiers = await readSpecifiers(file)
  if (specifiers.some(specifier => NODE_TEST.test(specifier))) return false
  return reachesPlaywright(root, file, 0, new Set())
}
