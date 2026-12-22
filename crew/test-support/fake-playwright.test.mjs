import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const FAKE = fileURLToPath(new URL('./fake-playwright.mjs', import.meta.url))
const SPEC = "import { test } from '@playwright/test'\ntest('works', async () => {})\n"

function world(body) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'testy-fakepw-')))
  mkdirSync(join(dir, 'suite', 'nested'), { recursive: true })
  writeFileSync(join(dir, 'suite', 'a.spec.mjs'), SPEC)
  writeFileSync(join(dir, 'suite', 'nested', 'b.spec.mjs'), SPEC)
  writeFileSync(join(dir, 'suite', 'notes.txt'), SPEC)
  writeFileSync(join(dir, 'secret.spec.mjs'), SPEC)
  const run = (file, env = {}) => new Promise(resolve => {
    const environment = { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: join(dir, 'report.json'), FAKE_PW_LOG: join(dir, 'pw.log'), ...env }
    execFile(process.execPath, [FAKE, 'test', file], { cwd: join(dir, 'suite'), env: environment }, (error, stdout, stderr) => resolve({ error, stderr }))
  })
  return Promise.resolve(body({ dir, run })).finally(() => rmSync(dir, { recursive: true, force: true }))
}

test('a spec directly inside the working directory runs and writes its report and log', () => world(async ({ dir, run }) => {
  const { error } = await run('a.spec.mjs')
  assert.equal(error, null)
  assert.equal(JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8')).suites[0].specs[0].title, 'works')
  assert.match(readFileSync(join(dir, 'pw.log'), 'utf8'), /\|a\.spec\.mjs\|all\|/)
}))

test('a spec outside the working directory, deeper in it, or not named .spec.mjs is refused before it is read', () => world(async ({ dir, run }) => {
  for (const file of ['../secret.spec.mjs', join(dir, 'secret.spec.mjs'), 'nested/b.spec.mjs', 'notes.txt', '/etc/hosts', '']) {
    const { error, stderr } = await run(file)
    assert.notEqual(error?.code ?? 0, 0, file)
    assert.match(stderr, /only runs a \.spec\.mjs file directly inside the working directory/, file)
  }
  assert.equal(existsSync(join(dir, 'report.json')), false)
}))

test('a link inside the folder cannot smuggle in a file from elsewhere, and a missing file is refused', () => world(async ({ dir, run }) => {
  symlinkSync(join(dir, 'secret.spec.mjs'), join(dir, 'suite', 'link.spec.mjs'))
  for (const file of ['link.spec.mjs', 'missing.spec.mjs']) {
    const { error, stderr } = await run(file)
    assert.notEqual(error?.code ?? 0, 0, file)
    assert.match(stderr, /directly inside the working directory/, file)
  }
}))

test('the report and the log may only be written under the temporary folder, with the expected names', () => world(async ({ dir, run }) => {
  for (const env of [{ PLAYWRIGHT_JSON_OUTPUT_FILE: '/etc/report.json' }, { PLAYWRIGHT_JSON_OUTPUT_FILE: join(dir, 'other.txt') }, { FAKE_PW_LOG: '/etc/pw.log' }, { FAKE_PW_LOG: join(dir, 'pw.txt') }, { FAKE_PW_LOG: join(dir, '..', '..', 'pw.log') }, { FAKE_PW_LOG: '' }]) {
    const { error, stderr } = await run('a.spec.mjs', env)
    assert.notEqual(error?.code ?? 0, 0, JSON.stringify(env))
    assert.match(stderr, /only writes (report|log) files/, JSON.stringify(env))
  }
}))
