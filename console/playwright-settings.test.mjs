import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { findPlaywrightSettings } from './playwright-settings.mjs'

const CONFIG = 'export default {}\n'

// A copy of a project: `files` maps a path inside the copy to its text.
async function makeCopy(files) {
  const parent = await realpath(await mkdtemp(join(tmpdir(), 'testy-settings-')))
  const top = join(parent, 'copy')
  for (const [path, text] of Object.entries(files)) {
    await mkdir(join(top, path, '..'), { recursive: true })
    await writeFile(join(top, path), text)
  }
  await mkdir(top, { recursive: true })
  return { parent, top }
}

test('settings beside the test are found', async () => {
  const { top } = await makeCopy({ 'sample/early-check.spec.mjs': '', 'sample/playwright.config.mjs': CONFIG })
  assert.equal(await findPlaywrightSettings({ top, file: 'sample/early-check.spec.mjs' }), join(top, 'sample', 'playwright.config.mjs'))
})

test('settings one folder up, and in the top folder, are found', async () => {
  const one = await makeCopy({ 'tests/deep/a.spec.mjs': '', 'tests/playwright.config.ts': CONFIG })
  assert.equal(await findPlaywrightSettings({ top: one.top, file: 'tests/deep/a.spec.mjs' }), join(one.top, 'tests', 'playwright.config.ts'))
  const top = await makeCopy({ 'tests/a.spec.mjs': '', 'playwright.config.cjs': CONFIG })
  assert.equal(await findPlaywrightSettings({ top: top.top, file: 'tests/a.spec.mjs' }), join(top.top, 'playwright.config.cjs'))
})

test('when both are present the nearest one wins', async () => {
  const { top } = await makeCopy({ 'tests/a.spec.mjs': '', 'tests/playwright.config.mjs': CONFIG, 'playwright.config.ts': CONFIG })
  assert.equal(await findPlaywrightSettings({ top, file: 'tests/a.spec.mjs' }), join(top, 'tests', 'playwright.config.mjs'))
})

test('every name Playwright accepts is found, and an unrelated name is not', async () => {
  for (const extension of ['ts', 'js', 'mts', 'mjs', 'cts', 'cjs']) {
    const { top } = await makeCopy({ 'a.spec.mjs': '', [`playwright.config.${extension}`]: CONFIG })
    assert.equal(await findPlaywrightSettings({ top, file: 'a.spec.mjs' }), join(top, `playwright.config.${extension}`), extension)
  }
  const other = await makeCopy({ 'a.spec.mjs': '', 'playwright.config.json': CONFIG, 'playwright.config': CONFIG })
  assert.equal(await findPlaywrightSettings({ top: other.top, file: 'a.spec.mjs' }), null)
})

test('none found gives null, and the search never goes above the top folder', async () => {
  const { parent, top } = await makeCopy({ 'tests/a.spec.mjs': '' })
  await writeFile(join(parent, 'playwright.config.mjs'), CONFIG)
  assert.equal(await findPlaywrightSettings({ top, file: 'tests/a.spec.mjs' }), null)
  assert.equal(await findPlaywrightSettings({ top, file: '../outside.spec.mjs' }), null)
})

test('a link that leads outside the copy is ignored, and a link inside it is not', async () => {
  const { parent, top } = await makeCopy({ 'tests/a.spec.mjs': '', 'real/playwright.config.mjs': CONFIG })
  await writeFile(join(parent, 'elsewhere.config.mjs'), CONFIG)
  await symlink(join(parent, 'elsewhere.config.mjs'), join(top, 'tests', 'playwright.config.mjs'))
  await symlink(join(parent), join(top, 'playwright.config.js'), 'dir')
  assert.equal(await findPlaywrightSettings({ top, file: 'tests/a.spec.mjs' }), null, 'a link to a file outside, and a link to a folder, are ignored')
  await symlink(join(top, 'real', 'playwright.config.mjs'), join(top, 'tests', 'playwright.config.cjs'))
  assert.equal(await findPlaywrightSettings({ top, file: 'tests/a.spec.mjs' }), join(top, 'tests', 'playwright.config.cjs'))
})

test('a folder named like a settings file is not a settings file', async () => {
  const { top } = await makeCopy({ 'a.spec.mjs': '' })
  await mkdir(join(top, 'playwright.config.ts'))
  assert.equal(await findPlaywrightSettings({ top, file: 'a.spec.mjs' }), null)
})
