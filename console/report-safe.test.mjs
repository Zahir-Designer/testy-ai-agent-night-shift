import test from 'node:test'
import assert from 'node:assert/strict'
import { createCleaner, createDiffCleaner, createProseCleaner } from './report-safe.mjs'

test('the cleaner hides the project folder, settings, secrets and folders outside the project, as before', () => {
  const clean = createCleaner({ projectRoot: '/Users/someone/project//', hide: ['sk-secret'] })
  const cleaned = clean('OPENAI_API_KEY=sk-secret-value-123 in /Users/someone/project/a.js and /Users/other/.ssh/id_rsa and ~/notes and ../up')
  assert.equal(cleaned, 'OPENAI_API_KEY=[hidden] in a.js and a folder outside the project and a folder outside the project and a folder outside the project')
  assert.equal(createCleaner({ projectRoot: '/Users/someone/project' })('see /Users/someone/project'), 'see the project folder')
})

test('a project folder of 50,000 characters full of slashes is cleaned in under 200 ms', () => {
  const started = performance.now()
  const clean = createCleaner({ projectRoot: `/a${'/'.repeat(50_000)}b` })
  assert.equal(clean('plain words'), 'plain words')
  assert.ok(performance.now() - started < 200, 'cleaning took too long')
})

const HIDDEN = 'a folder outside the project'
const diffClean = createDiffCleaner({ projectRoot: '/Users/someone/project', hide: ['sk-secret-value'] })

test('the prose rule and the code rule have their own names, and the first is the old cleaner', () => {
  assert.equal(createCleaner, createProseCleaner)
  assert.equal(createProseCleaner()('open /claims/1'), `open ${HIDDEN}`)
})

test('code lines stay exactly as written: comments, routes, regular expressions and web addresses', () => {
  for (const line of [
    '+// One pending claim is created for the whole file and both tests use it.',
    '+  await page.goto(\'/\')',
    ' await page.goto("/claims/1")',
    '+/// doc comment /* block */ and a lone / slash',
    '+/** JSDoc with **bold** and `ticks` */',
    '-const route = /^\\/claims\\/\\d+$/.test(path) // patrol',
    '+const home = \'https://example.com/home/tmp/etc\'',
    '+import { a } from \'./a.mjs\''
  ]) assert.equal(diffClean(line, 'sample/a.spec.mjs'), line)
})

test('code lines hide every kind of private path', () => {
  const paths = ['/Users/x/a.js', '/home/x', '/root/.ssh', '/private/var/x', '/tmp/x', '/var/log/x', '/etc/passwd', '/opt/x', '/Volumes/Disk/x', '/mnt/x', '~/notes', '../../up', 'C:\\Users\\x', 'file:///srv/x']
  for (const path of paths) {
    assert.equal(diffClean(`+const p = '${path}'`, 'a.mjs'), `+const p = '${HIDDEN}'`, path)
    assert.equal(diffClean(`+${path}`, 'a.mjs'), `+${HIDDEN}`, `${path} at the start`)
    assert.equal(diffClean(`-// see ${path} now`, 'a.mjs'), `-// see ${HIDDEN} now`, `${path} in a comment`)
  }
  assert.equal(diffClean('+import x from \'../lib/x.mjs\'', 'sample/deep/a.mjs'), '+import x from \'../lib/x.mjs\'')
  assert.equal(diffClean('+import x from \'../../x.mjs\'', 'sample/a.mjs'), `+import x from '${HIDDEN}'`)
})

test('code lines hide the project folder, settings and every value in hide', () => {
  assert.equal(diffClean('+x(\'/Users/someone/project/sample/a.js\')'), '+x(\'sample/a.js\')')
  assert.equal(diffClean('+const key = \'sk-secret-value\' // OPENAI_API_KEY=abcdef'), '+const key = \'[hidden]\' // OPENAI_API_KEY=[hidden]')
})

test('the code rule is linear on lines full of slashes and dots', () => {
  const started = performance.now()
  diffClean(`+${'/'.repeat(50_000)}`, 'a.mjs')
  diffClean(`+${'../'.repeat(20_000)}`, 'a.mjs')
  diffClean(`+${' /'.repeat(20_000)}`, 'a.mjs')
  assert.ok(performance.now() - started < 500, 'cleaning took too long')
})
