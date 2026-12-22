import { execFile, spawn } from 'node:child_process'
import { cp, mkdir, rm, symlink } from 'node:fs/promises'
import { join } from 'node:path'
import { findProgram, minimalEnvironment } from './programs.mjs'

const COPIED = ['sample', 'demo']
const ARTIFACTS = ['test-results', 'playwright-report']
const HEADER = /^(diff --git|---|\+\+\+) /
const MAX_BUFFER = 20 * 1024 * 1024

const isArtifact = path => ARTIFACTS.some(name => path.split('/').includes(name))

async function copyApp(repoRoot, target) {
  for (const name of COPIED) {
    await cp(join(repoRoot, name), join(target, name), { recursive: true, filter: source => !isArtifact(source) })
  }
}

// An isolated copy of sample/ (with the demo app it imports): `pristine` stays untouched,
// `patched` is what an editor may change. node_modules is linked so Playwright resolves.
export async function prepareWorkspace(repoRoot, dir) {
  await rm(dir, { recursive: true, force: true })
  await mkdir(dir, { recursive: true })
  await copyApp(repoRoot, join(dir, 'pristine'))
  await copyApp(repoRoot, join(dir, 'patched'))
  await symlink(join(repoRoot, 'node_modules'), join(dir, 'node_modules'), 'dir')
  return { suiteDir: join(dir, 'patched', 'sample') }
}

function run(command, args, options, input) {
  return new Promise((resolve, reject) => {
    const child = spawn(findProgram(command), args, { ...options, env: minimalEnvironment(), stdio: ['pipe', 'pipe', 'pipe'] })
    const out = []
    child.stdout.on('data', chunk => out.push(chunk))
    child.stderr.on('data', chunk => out.push(chunk))
    child.on('error', reject)
    child.on('close', code => resolve({ code, output: Buffer.concat(out).toString('utf8') }))
    child.stdin.end(input ?? '')
  })
}

function relativeHeaders(text) {
  return text.split('\n')
    .map(line => HEADER.test(line) ? line.replaceAll('a/pristine/', 'a/').replaceAll('b/patched/', 'b/') : line)
    .join('\n')
}

// A unified diff of everything an editor changed, with paths relative to the repository root.
export async function createPatch(dir) {
  for (const name of ARTIFACTS) await rm(join(dir, 'patched', 'sample', name), { recursive: true, force: true })
  const args = ['-c', 'core.quotepath=off', 'diff', '--no-index', '--no-ext-diff', '--no-color', '--', 'pristine', 'patched']
  const stdout = await new Promise((resolve, reject) => {
    execFile(findProgram('git'), args, { cwd: dir, env: minimalEnvironment(), maxBuffer: MAX_BUFFER }, (error, out) => {
      if (error && error.code !== 1) reject(error)
      else resolve(out)
    })
  })
  return relativeHeaders(stdout)
}

export async function applyPatch(dir, diff) {
  const { code, output } = await run('patch', ['-p1', '--silent', '--no-backup-if-mismatch'], { cwd: join(dir, 'patched') }, diff)
  if (code !== 0) throw new Error(`The patch does not apply to a clean copy of sample/: ${output.trim().split('\n')[0]}`)
}
